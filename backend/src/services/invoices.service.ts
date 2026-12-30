import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { Invoice, PaymentMethod } from '../entities/invoice.entity';
import { InvoiceItem } from '../entities/invoice-item.entity';
import { SalePoint } from '../entities/sale-point.entity';
import { Shift, ShiftStatus } from '../entities/shift.entity';
import { WalletType } from '../entities/wallet.entity';
import { User, UserRole } from '../entities/user.entity';
import { addCash } from '../cash.util';
import { logMovement } from './products.service';
import { addLot, consumeLots, round3, validQty, fmtQty } from '../stock.util';

const OPERATOR_WALLET: Record<string, WalletType> = {
  UNITEL: WalletType.MSELLER,
  AFRICELL: WalletType.AFRIMONEY,
  ZAP: WalletType.TELPLAY_ZAP,
  DSTV: WalletType.TELPLAY_ZAP,
};

/** Produtos avulsos (Apollo Butter, biscoitos, etc.): sem operadora, sem destinatário, sem carteira. */
const PRODUCT_OP = 'PRODUTOS';
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const r2 = (n: number) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

/** Ano em hora de Luanda (UTC+1, sem hora de verão). */
const anoEmLuanda = (d = new Date()) => new Date(d.getTime() + 60 * 60 * 1000).getUTCFullYear();
/** Data de hoje em Luanda: AAAA-MM-DD */
const dataEmLuanda = (d = new Date()) => new Date(d.getTime() + 60 * 60 * 1000).toISOString().slice(0, 10);

export interface CreateInvoiceInput {
  clientName?: string;
  clientNif?: string;
  clientPhone?: string;
  notes?: string;
  /** Correção: id da fatura anulada que esta substitui */
  correctsInvoiceId?: string;
  /** Só o administrador: autoriza vender com stock negativo */
  allowNegativeStock?: boolean;
  paymentMethod: PaymentMethod;
  salePointId: string;
  operatorName: string;
  items: Array<{
    operator: string;
    name: string;
    recipient?: string;
    productId?: string;
    quantity: number;
    price?: number;
  }>;
}

@Injectable()
export class InvoicesService {
  constructor(
    @InjectRepository(Invoice)
    private readonly invoiceRepo: Repository<Invoice>,
    @InjectDataSource()
    private readonly dataSource: DataSource,
  ) {}

  /**
   * Resumo separado em 3 blocos, para hoje / 7 dias / 30 dias (hora de Luanda):
   *  - SALDO: recargas e planos (Unitel, Africell, ZAP, DStv…)
   *  - CANTINA: produtos vendidos por fatura + vendas feitas à mão apanhadas no inventário
   *  - FATURAÇÃO: faturas emitidas e anuladas
   */
  async breakdown() {
    const out: any = {};
    const periods: Array<[string, string]> = [
      ['today', `(now() AT TIME ZONE 'Africa/Luanda')::date`],
      ['d7', `((now() AT TIME ZONE 'Africa/Luanda')::date - 6)`],
      ['d30', `((now() AT TIME ZONE 'Africa/Luanda')::date - 29)`],
    ];
    for (const [key, from] of periods) {
      const cond = `(i."createdAt" AT TIME ZONE 'Africa/Luanda')::date >= ${from} AND i."status" <> 'ANULADA'`;
      const [bal] = await this.dataSource.query(
        `SELECT COALESCE(SUM(ii."totalPrice"),0) AS "total", COUNT(DISTINCT i."id")::int AS "docs"
           FROM "invoice_items" ii JOIN "invoices" i ON i."id" = ii."invoiceId"
          WHERE ii."productId" IS NULL AND ${cond}`,
      );
      const [can] = await this.dataSource.query(
        `SELECT COALESCE(SUM(ii."totalPrice"),0) AS "total",
                COALESCE(SUM(ii."totalPrice" - COALESCE(ii."unitCost",0) * ii."quantity"),0) AS "profit",
                COUNT(DISTINCT i."id")::int AS "docs"
           FROM "invoice_items" ii JOIN "invoices" i ON i."id" = ii."invoiceId"
          WHERE ii."productId" IS NOT NULL AND ${cond}`,
      );
      const [man] = await this.dataSource.query(
        `SELECT COALESCE(SUM(-"quantity" * COALESCE("unitPrice",0)),0) AS "total",
                COALESCE(SUM(-"quantity" * (COALESCE("unitPrice",0) - COALESCE("unitCost",0))),0) AS "profit"
           FROM "stock_movements" s WHERE s."type" = 'VENDA_MANUAL' AND (s."createdAt" AT TIME ZONE 'Africa/Luanda')::date >= ${from}`,
      );
      const [loss] = await this.dataSource.query(
        `SELECT COALESCE(SUM(-"quantity" * COALESCE("unitCost",0)),0) AS "total"
           FROM "stock_movements" s WHERE s."type" = 'PERDA' AND (s."createdAt" AT TIME ZONE 'Africa/Luanda')::date >= ${from}`,
      );
      const [fat] = await this.dataSource.query(
        `SELECT COUNT(*) FILTER (WHERE i."status" <> 'ANULADA')::int AS "issued",
                COALESCE(SUM(i."total") FILTER (WHERE i."status" <> 'ANULADA'),0) AS "total",
                COUNT(*) FILTER (WHERE i."status" = 'ANULADA')::int AS "voided",
                COALESCE(SUM(i."total") FILTER (WHERE i."status" = 'ANULADA'),0) AS "voidedTotal"
           FROM "invoices" i WHERE (i."createdAt" AT TIME ZONE 'Africa/Luanda')::date >= ${from}`,
      );
      const r2 = (v: any) => Math.round(Number(v) * 100) / 100;
      out[key] = {
        saldo: { total: r2(bal.total), docs: bal.docs },
        cantina: {
          invoiced: r2(can.total),
          manual: r2(man.total),
          total: r2(Number(can.total) + Number(man.total)),
          profit: r2(Number(can.profit) + Number(man.profit)),
          losses: r2(loss.total),
          netProfit: r2(Number(can.profit) + Number(man.profit) - Number(loss.total)),
          docs: can.docs,
        },
        faturacao: { issued: fat.issued, total: r2(fat.total), voided: fat.voided, voidedTotal: r2(fat.voidedTotal) },
      };
    }
    return out;
  }

  async findAll(user: User, salePointId?: string) {
    // Operadores só veem as faturas que eles próprios emitiram
    const where: any = user.role === UserRole.ADMIN ? (salePointId ? { salePoint: { id: salePointId } } : {}) : { createdById: user.id };
    return this.invoiceRepo.find({
      where,
      order: { createdAt: 'DESC' },
      take: user.role === UserRole.ADMIN ? 500 : 200,
      relations: ['items', 'salePoint'],
    });
  }

  /**
   * Emite uma fatura. Tudo acontece numa única transacção: ou grava tudo
   * (fatura, itens, número, saldo das carteiras, dinheiro do ponto) ou não grava nada.
   */
  /** Usa a transacção em curso (se houver) ou abre uma nova */
  private tx<T>(em: EntityManager | undefined, fn: (m: EntityManager) => Promise<T>): Promise<T> {
    return em ? fn(em) : this.dataSource.transaction(fn);
  }

  async create(data: CreateInvoiceInput, user: User, em?: EntityManager) {
    const isAdmin = user.role === UserRole.ADMIN;
    // Operadores só vendem no seu ponto
    if (!isAdmin) {
      if (!user.salePointId) throw new BadRequestException('A sua conta não tem ponto de venda. Fale com o administrador.');
      data = { ...data, salePointId: user.salePointId };
    }
    // ---------- 1) Validar antes de tocar na base de dados ----------
    if (!data?.salePointId) throw new BadRequestException('Escolha o ponto de venda.');
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(data.salePointId))) {
      throw new NotFoundException('Ponto de venda não encontrado.');
    }
    if (!Array.isArray(data.items) || data.items.length === 0) {
      throw new BadRequestException('A fatura precisa de pelo menos um item.');
    }
    const paymentMethod = data.paymentMethod || PaymentMethod.CASH;
    if (!Object.values(PaymentMethod).includes(paymentMethod)) {
      throw new BadRequestException('Forma de pagamento inválida.');
    }

    const notes = String(data.notes ?? '').trim();
    if (notes.length > 500) throw new BadRequestException('As observações são demasiado longas (máximo 500 caracteres).');

    const lines = data.items.map((it) => {
      const operator = String(it.operator || '').toUpperCase();
      const quantity = Number(it.quantity);
      const isProduct = operator === PRODUCT_OP;
      if (!isProduct && !OPERATOR_WALLET[operator]) throw new BadRequestException(`Operadora inválida: "${it.operator}".`);
      if (isProduct) {
        // Produtos vêm do cadastro (stock): nome e preço são resolvidos no servidor
        if (!UUID_RE.test(String(it.productId ?? ''))) throw new BadRequestException('Escolha o produto na lista de produtos (cadastro).');
        if (!Number.isFinite(quantity) || quantity <= 0 || quantity > 100000 || round3(quantity) !== quantity) throw new BadRequestException('Quantidade inválida (use no máximo 3 casas decimais, ex.: 0,750 kg).');
        return { operator, productId: String(it.productId), name: '', recipient: '', quantity, price: Number(it.price) || 0, total: 0, unitCost: null as number | null, unit: null as string | null };
      }
      const price = r2(Number(it.price));
      if (!String(it.name || '').trim()) throw new BadRequestException('Cada item precisa de uma descrição.');
      if (!String(it.recipient || '').trim()) {
        throw new BadRequestException(`Falta o número do telemóvel/cartão em "${it.name}".`);
      }
      if (!Number.isInteger(quantity) || quantity < 1 || quantity > 100) {
        throw new BadRequestException(`Quantidade inválida em "${it.name}" (1 a 100).`);
      }
      if (!Number.isFinite(price) || price <= 0) {
        throw new BadRequestException(`Preço inválido em "${it.name}".`);
      }
      return { operator, productId: null as string | null, name: String(it.name).trim(), recipient: String(it.recipient).trim(), quantity, price, total: r2(price * quantity), unitCost: null as number | null, unit: null as string | null };
    });
    // Uma fatura é só de produtos ou só de recargas/planos, nunca as duas coisas.
    const nProdutos = lines.filter((l) => l.operator === PRODUCT_OP).length;
    if (nProdutos > 0 && nProdutos < lines.length) {
      throw new BadRequestException('Uma fatura de produtos não pode misturar recargas/planos. Emita faturas separadas.');
    }
    // Permissões do operador: saldo (recargas/planos) e/ou produtos (cantina)
    if (!isAdmin) {
      if (nProdutos > 0 && !user.canSellProducts) throw new ForbiddenException('A sua conta não pode vender produtos.');
      if (nProdutos === 0 && !user.canSellBalance) throw new ForbiddenException('A sua conta não pode vender saldo (recargas e planos).');
    }

    // ---------- 2) Gravar tudo de uma vez ----------
    return this.tx(em, async (m) => {
      const salePoint = await m.findOne(SalePoint, { where: { id: data.salePointId } });
      if (!salePoint) throw new NotFoundException('Ponto de venda não encontrado.');

      // Produtos do stock: preço, nome e baixa de stock (negativo só com autorização do administrador)
      const allowNegative = isAdmin && data.allowNegativeStock === true;
      const stockMoves: Array<{ productId: string; name: string; qty: number; after: number; cost: number }> = [];
      for (const l of lines) {
        if (!l.productId) continue;
        const [p] = await m.query(`SELECT "id","name","salePrice","costPrice","isActive","unit" FROM "products" WHERE "id" = $1 FOR UPDATE`, [l.productId]);
        if (!p || !p.isActive) throw new BadRequestException('Produto não encontrado ou desactivado.');
        if (!validQty(l.quantity, p.unit)) throw new BadRequestException(`"${p.name}" vende-se em ${p.unit === 'KG' ? 'quilos' : p.unit === 'LT' ? 'litros' : 'unidades inteiras'}: quantidade inválida.`);
        l.name = p.name;
        l.unit = p.unit;
        l.unitCost = Number(p.costPrice);
        // Operador usa sempre o preço do cadastro; o administrador pode alterar o preço
        l.price = isAdmin && l.price > 0 ? r2(l.price) : Number(p.salePrice);
        l.total = r2(l.price * l.quantity);
        const rows = await m.query(`UPDATE "products" SET "stock" = "stock" - $1, "updatedAt" = now() WHERE "id" = $2 RETURNING "stock"`, [l.quantity, l.productId]);
        const after = Number((Array.isArray(rows[0]) ? rows[0][0] : rows[0]).stock);
        if (after < 0 && !allowNegative) {
          throw new BadRequestException({
            code: 'STOCK_INSUFICIENTE',
            message: `Stock insuficiente de "${p.name}": há ${fmtQty(round3(after + l.quantity), p.unit)} e a venda pede ${fmtQty(l.quantity, p.unit)}.`,
          });
        }
        await consumeLots(m, l.productId, Math.min(l.quantity, Math.max(round3(after + l.quantity), 0)), true);
        stockMoves.push({ productId: l.productId, name: p.name, qty: l.quantity, after, cost: Number(p.costPrice) });
      }
      const subtotal = r2(lines.reduce((s, l) => s + l.total, 0));

      // Abate nas carteiras (uma instrução SQL por carteira). Nunca fica abaixo de zero.
      const porCarteira = new Map<WalletType, number>();
      for (const l of lines) {
        const t = OPERATOR_WALLET[l.operator];
        if (!t) continue; // produtos avulsos não mexem nas carteiras
        porCarteira.set(t, r2((porCarteira.get(t) ?? 0) + l.total));
      }
      for (const [type, amount] of porCarteira) {
        const res = await m.query(
          `UPDATE "wallets" SET "balance" = GREATEST("balance" - $1, 0), "updatedAt" = now() WHERE "type" = $2`,
          [amount, type],
        );
        const affected = Array.isArray(res) ? res[1] : res?.rowCount;
        if (!affected) throw new BadRequestException(`Carteira ${type} não encontrada.`);
      }

      // Número sequencial sem buracos e sem repetições
      const year = anoEmLuanda();
      const invoiceNumber = await this.nextInvoiceNumber(m, year, dataEmLuanda());

      // Turno aberto DESTE operador neste ponto (cada operador tem o seu caixa)
      const shift = await m.findOne(Shift, {
        where: { salePoint: { id: salePoint.id }, status: ShiftStatus.OPEN, userId: user.id },
        order: { openedAt: 'DESC' },
      });
      if (!isAdmin && !shift) throw new BadRequestException('Abra o seu turno antes de vender.');

      const items = lines.map((l) => {
        const it = new InvoiceItem();
        it.operator = l.operator;
        it.productName = l.name;
        it.recipient = l.recipient;
        it.productId = l.productId;
        it.unitCost = l.unitCost;
        it.quantity = l.quantity;
        it.unit = l.unit;
        it.unitPrice = l.price;
        it.totalPrice = l.total;
        return it;
      });

      const invoice = m.create(Invoice, {
        invoiceNumber,
        clientName: data.clientName?.trim() || 'Consumidor Final',
        clientNif: data.clientNif?.trim() || null,
        clientPhone: data.clientPhone?.trim() || null,
        notes: notes || null,
        paymentMethod,
        subtotal,
        taxRate: 0, // Sem IVA
        taxAmount: 0,
        total: subtotal,
        operatorName: user.name,
        createdById: user.id,
        salePoint,
        shift: shift ?? null,
        items,
      } as Partial<Invoice>);
      const saved = await m.save(Invoice, invoice);

      // Correção: liga a fatura nova à anulada (e vice-versa)
      if (data.correctsInvoiceId) {
        const [orig] = await m.query(`SELECT "invoiceNumber","status","replacedByNumber" FROM "invoices" WHERE "id" = $1`, [data.correctsInvoiceId]);
        if (!orig || orig.status !== 'ANULADA' || orig.replacedByNumber) throw new BadRequestException('A fatura a corrigir tem de estar anulada e ainda sem substituta.');
        await m.query(`UPDATE "invoices" SET "correctsNumber" = $1 WHERE "id" = $2`, [orig.invoiceNumber, saved.id]);
        await m.query(`UPDATE "invoices" SET "replacedByNumber" = $1 WHERE "id" = $2`, [saved.invoiceNumber, data.correctsInvoiceId]);
        (saved as any).correctsNumber = orig.invoiceNumber;
      }

      for (const mv of stockMoves) {
        await logMovement(m, { id: mv.productId, name: mv.name }, 'VENDA', -mv.qty, mv.after, { invoiceId: saved.id, userName: user.name, note: mv.after < 0 ? 'Stock negativo autorizado pelo administrador' : null });
      }

      // Dinheiro físico entra no caixa do ponto (soma atómica)
      if (paymentMethod === PaymentMethod.CASH) {
        await addCash(m, salePoint.id, subtotal, shift?.id);
      }

      return saved;
    });
  }

  /**
   * Anula uma fatura. Nunca apaga: fica no histórico como ANULADA, o número não se reutiliza,
   * as carteiras recuperam o valor das recargas e o caixa do ponto devolve o dinheiro recebido.
   */
  async voidInvoice(id: string, reason: string, user: User, em?: EntityManager) {
    const by = user.name;
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(id))) {
      throw new NotFoundException('Fatura não encontrada.');
    }
    const why = String(reason ?? '').trim();
    if (why.length < 3) throw new BadRequestException('Escreva o motivo da anulação.');
    return this.tx(em, async (m) => {
      const inv = await m.findOne(Invoice, { where: { id }, relations: ['items', 'salePoint'] });
      if (!inv) throw new NotFoundException('Fatura não encontrada.');
      if (inv.status === 'ANULADA') throw new BadRequestException('Esta fatura já está anulada.');
      // Operador: só as suas faturas, do dia de hoje, enquanto o turno em que foram emitidas está aberto
      if (user.role !== UserRole.ADMIN) {
        if (inv.createdById !== user.id) throw new ForbiddenException('Só pode corrigir faturas que você emitiu.');
        if ((/^FR (\d{4}-\d{2}-\d{2})\//.exec(inv.invoiceNumber)?.[1] ?? dataEmLuanda(inv.createdAt)) !== dataEmLuanda()) throw new ForbiddenException('Só pode corrigir faturas de hoje. Fale com o administrador.');
        const [sh] = await m.query(`SELECT s."closedAt" FROM "invoices" i LEFT JOIN "shifts" s ON s."id" = i."shiftId" WHERE i."id" = $1`, [id]);
        if (sh?.closedAt) throw new ForbiddenException('O turno desta fatura já foi fechado. Fale com o administrador.');
      }

      const porCarteira = new Map<WalletType, number>();
      for (const it of inv.items) {
        const t = OPERATOR_WALLET[String(it.operator).toUpperCase()];
        if (!t) continue;
        porCarteira.set(t, r2((porCarteira.get(t) ?? 0) + Number(it.totalPrice)));
      }
      for (const [type, amount] of porCarteira) {
        await m.query(`UPDATE "wallets" SET "balance" = "balance" + $1, "updatedAt" = now() WHERE "type" = $2`, [amount, type]);
      }
      if (inv.paymentMethod === PaymentMethod.CASH && inv.salePoint) {
        const [row] = await m.query(`SELECT "shiftId" FROM "invoices" WHERE "id" = $1`, [id]);
        await addCash(m, inv.salePoint.id, -Number(inv.total), row?.shiftId);
      }
      for (const it of inv.items) {
        if (!it.productId) continue;
        const rows = await m.query(`UPDATE "products" SET "stock" = "stock" + $1, "updatedAt" = now() WHERE "id" = $2 RETURNING "name", "stock"`, [it.quantity, it.productId]);
        const row = Array.isArray(rows[0]) ? rows[0][0] : rows[0];
        if (row) await addLot(m, { productId: it.productId, qty: Number(it.quantity), unitCost: Number(it.unitCost ?? 0), source: 'ANULACAO' });
        if (row) await logMovement(m, { id: it.productId, name: row.name }, 'ANULACAO', Number(it.quantity), Number(row.stock), { invoiceId: id, userName: by ?? null, note: `Anulação da fatura ${inv.invoiceNumber}` });
      }
      await m.query(
        `UPDATE "invoices" SET "status" = 'ANULADA', "voidedAt" = now(), "voidReason" = $1, "updatedAt" = now() WHERE "id" = $2`,
        [by ? `${why} (por ${by})` : why, id],
      );
      return m.findOne(Invoice, { where: { id }, relations: ['items', 'salePoint'] });
    });
  }

  /**
   * Corrigir = anular a fatura errada (com motivo) e emitir a nova, tudo numa só transacção:
   * se a nova falhar, a original não é anulada.
   */
  async correct(id: string, reason: string, data: CreateInvoiceInput, user: User) {
    if (String(reason ?? '').trim().length < 3) throw new BadRequestException('Escreva o motivo da correção (mínimo 3 letras).');
    return this.dataSource.transaction(async (m) => {
      await this.voidInvoice(id, `Correção: ${String(reason ?? '').trim()}`, user, m);
      return this.create({ ...data, correctsInvoiceId: id }, user, m);
    });
  }

  /**
   * Incrementa o contador da série numa só instrução (atómica).
   * Na primeira vez que a série é usada, arranca depois do maior número já existente,
   * para nunca colidir com faturas anteriores.
   */
  private async nextInvoiceNumber(m: DataSource['manager'], year: number, date: string): Promise<string> {
    const key = `FR-${year}`;
    // Formato: FR 2026-12-13/0007 → a data da fatura + contador do ano (nunca repete, nunca volta atrás).
    // Os números antigos (FR 2026/0001) continuam válidos e o contador segue a partir deles.
    const [{ max }] = await m.query(
      `SELECT COALESCE(MAX(CAST(substring("invoiceNumber" from '/([0-9]+)$') AS int)), 0) AS max
         FROM "invoices" WHERE "invoiceNumber" LIKE $1`,
      [`FR ${year}%`],
    );
    const rows = await m.query(
      `INSERT INTO "document_sequences" ("key", "lastNumber") VALUES ($1, $2)
       ON CONFLICT ("key") DO UPDATE SET "lastNumber" = "document_sequences"."lastNumber" + 1
       RETURNING "lastNumber"`,
      [key, Number(max) + 1],
    );
    const n = Number(rows[0].lastNumber);
    return `FR ${date}/${String(n).padStart(4, '0')}`;
  }
}
