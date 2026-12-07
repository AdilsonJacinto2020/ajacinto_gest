import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC = 'isPublic';
export const ADMIN_ONLY = 'adminOnly';

/** Rota aberta (sem sessão): só estado do sistema, primeira configuração e login. */
export const Public = () => SetMetadata(IS_PUBLIC, true);
/** Só o administrador. */
export const AdminOnly = () => SetMetadata(ADMIN_ONLY, true);
