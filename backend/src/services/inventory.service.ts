import { BadRequestException, ForbiddenException, Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { InventoryCount, InventoryLine, Product } from '../entities/product.entity';
import { User, UserRole } from '../entities/user.entity';
import { logMovement, syncLots } from './products.service';
import { round3, DECIMAL_UNITS, consumeLots } from '../stock.util';

const LOSS_KINDS = ['VALIDADE', 'ESTRAGADO', 'ROUBO', 'OUTRO'];
const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DAY = 86400000;

/** Início (00:00 hora de Luanda, UTC+1) da última sexta-feira, incluindo hoje se for sexta. */
export function lastFridayStart(now = new Date()): { start: Date; isFriday: boolean; daysLate: number } {
  const luanda = new Date(now.getTime() + 3600000);
  const dow = luanda.getUTCDay(); // 0=domingo … 5=sexta
  const daysLate = (dow - 5 + 7) % 7;
  const midnight = Date.UTC(luanda.getUTCFullYear(), luanda.getUTCMonth(), luanda.getUTCDate());
  return { start: new Date(midnight - daysLate * DAY - 3600000), isFriday: daysLate === 0, daysLate };
}

@Injectable()
export class InventoryService {
  constructor(@InjectDataSource() private readonly ds: DataSource) {}

  private canCount(user: User) {
    return user.role === UserRole.ADMIN || user.canSellProducts;
  }

  /**
   * O inventário é semanal, às sextas. Fica "em falta" a partir de sexta e continua em falta
   * (em atraso) até alguém o fazer. Só conta se já havia produtos antes dessa sexta.
   */
  async status(user: User) {
    if (!this.canCount(user)) return { due: false, overdue: false, isFriday: false, lastCountAt: null, lastCountBy: null, activeProducts: 0 };
    const { start, isFriday, daysLate } = lastFridayStart();
    const [p] = await this.ds.query(`SELECT COUNT(*)::int AS n, MIN("createdAt") AS first FROM "products" WHERE "isActive" = true`);
    const [last] = await this.ds.query(`SELECT "createdAt", "userName" FROM "inventory_counts" ORDER BY "createdAt" DESC LIMIT 1`);
    const doneThisWeek = !!last && new Date(last.createdAt) >= start;
    const existedBefore = p.first && new Date(p.first) < new Date(start.getTime() + DAY); // já havia produtos até esse dia
    const due = p.n > 0 && !doneThisWeek && !!existedBefore;
    return {
      due,
      overdue: due && !isFriday,
      isFriday,
      daysLate,
      lastCountAt: last?.createdAt ?? null,
      lastCountBy: last?.userName ?? null,
      activeProducts: p.n,
    };
  }

  /** Regista a contagem: compara com o stock do sistema, guarda as diferenças e acerta o stock. */
  async create(user: User, b: { lines: Array<{ productId: string; counted: number; reason?: string; lossKind?: string; note?: string }>; notes?: string }) {
    if (!this.canCount(user)) throw new ForbiddenException('A sua conta não pode fazer o inventário.');
    if (!Array.isArray(b?.lines) || b.lines.length === 0) throw new BadRequestException('Conte pelo menos um produto.');
    const counted = new Map<string, number>();
    const why = new Map<string, { reason?: string; lossKind?: string; note?: string }>();
    for (const l of b.lines) {
      const n = Number(String(l?.counted).replace(',', '.'));
      if (!UUID.test(String(l?.productId)) || !Number.isFinite(n) || n < 0 || n > 1000000 || round3(n) !== n) {
        throw new BadRequestException('Contagem inválida (0 ou mais; no máximo 3 casas decimais).');
      }
      counted.set(String(l.productId), n);
      why.set(String(l.productId), { reason: l?.reason ? String(l.reason).toUpperCase() : undefined, lossKind: l?.lossKind ? String(l.lossKind).toUpperCase() : undefined, note: l?.note ? String(l.note).trim() : undefined });
    }
    return this.ds.transaction(async (m) => {
      const products = await m.query(`SELECT "id","name","stock","costPrice","salePrice","unit" FROM "products" WHERE "isActive" = true ORDER BY "name" FOR UPDATE`);
      const missing = products.filter((p: any) => !counted.has(p.id));
      if (missing.length) throw new BadRequestException(`Falta contar: ${missing.map((p: any) => p.name).join(', ')}.`);

      let totalDiff = 0;
      let valueDiff = 0;
      const lines: Array<{ productId: string; productName: string; expected: number; counted: number; difference: number; reason: string | null; note: string | null }> = [];
      let salesValue = 0;
      let lossValue = 0;
      for (const p of products) {
        const c = counted.get(p.id)!;
        if (!DECIMAL_UNITS.includes(p.unit) && !Number.isInteger(c)) throw new BadRequestException(`"${p.name}" conta-se em unidades inteiras.`);
        const diff = round3(c - Number(p.stock));
        totalDiff += diff;
        valueDiff += diff * Number(p.costPrice);
        // Cada diferença precisa de um motivo: falta → venda não registada ou perda; sobra → entrada não registada ou erro
        const w = why.get(p.id) ?? {};
        let reason: string | null = null;
        let note: string | null = w.note || null;
        if (diff < 0) {
          reason = w.reason === 'VENDA' || w.reason === 'PERDA' ? w.reason : null;
          if (!reason) throw new BadRequestException(`"${p.name}": faltam ${-diff}. Diga se foi VENDA (não registada) ou PERDA.`);
          if (reason === 'PERDA') {
            const k = w.lossKind && LOSS_KINDS.includes(w.lossKind) ? w.lossKind : 'ESTRAGADO';
            if (k === 'OUTRO' && (!note || note.length < 3)) throw new BadRequestException(`"${p.name}": escreva o que aconteceu à perda.`);
            note = `${k}${note ? ': ' + note : ''}`;
            lossValue += -diff * Number(p.costPrice);
          } else salesValue += -diff * Number(p.salePrice);
        } else if (diff > 0) {
          reason = w.reason === 'ENTRADA' || w.reason === 'ERRO' ? w.reason : 'ERRO';
        }
        lines.push({ productId: p.id, productName: p.name, expected: Number(p.stock), counted: c, difference: diff, reason, note });
      }
      const inv = await m.save(
        InventoryCount,
        m.create(InventoryCount, { userName: user.name, userId: user.id, totalDifference: totalDiff, valueDifference: Math.round(valueDiff * 100) / 100, notes: b.notes?.trim() || null }),
      );
      for (const l of lines) {
        await m.save(InventoryLine, m.create(InventoryLine, { inventoryId: inv.id, ...l }));
        if (l.difference !== 0) {
          await m.query(`UPDATE "products" SET "stock" = $1, "updatedAt" = now() WHERE "id" = $2`, [l.counted, l.productId]);
          const pr = products.find((x: any) => x.id === l.productId);
          if (l.reason === 'VENDA') {
            await consumeLots(m, l.productId, -l.difference, true);
            await logMovement(m, { id: l.productId, name: l.productName }, 'VENDA_MANUAL', l.difference, l.counted, { unitCost: Number(pr.costPrice), unitPrice: Number(pr.salePrice), note: 'Venda não registada (correção de inventário)' + (l.note ? ': ' + l.note : ''), userName: user.name });
          } else if (l.reason === 'PERDA') {
            await consumeLots(m, l.productId, -l.difference, false);
            await logMovement(m, { id: l.productId, name: l.productName }, 'PERDA', l.difference, l.counted, { unitCost: Number(pr.costPrice), note: 'Perda apanhada no inventário: ' + l.note, userName: user.name });
          } else {
            await syncLots(m, l.productId, l.difference, Number(pr.costPrice), 'INVENTARIO');
            await logMovement(m, { id: l.productId, name: l.productName }, 'INVENTARIO', l.difference, l.counted, { note: 'Correção de inventário' + (l.reason === 'ENTRADA' ? ': entrada não registada' : ': contagem anterior errada') + (l.note ? ' — ' + l.note : ''), userName: user.name });
          }
        }
      }
      return { id: inv.id, createdAt: inv.createdAt, userName: user.name, totalDifference: totalDiff, valueDifference: Math.round(valueDiff * 100) / 100, salesValue: r2(salesValue), lossValue: r2(lossValue), lines };
    });
  }

  async list() {
    const counts = await this.ds.getRepository(InventoryCount).find({ order: { createdAt: 'DESC' }, take: 20 });
    const lines = counts.length ? await this.ds.getRepository(InventoryLine).find() : [];
    return counts.map((c) => ({
      ...c,
      valueDifference: Number(c.valueDifference),
      lines: lines.filter((l) => l.inventoryId === c.id),
    }));
  }
}
