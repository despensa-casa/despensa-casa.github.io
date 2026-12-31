/** Error con un mensaje que se puede enseñar tal cual. */
export class AppError extends Error { constructor(message, options) { super(message, options); this.name = this.constructor.name; this.status = options?.status ?? null; } }
/** No hay sesión de Google o ha caducado (dura una hora). */
export class SessionError extends AppError {}
/** Esta cuenta no puede abrir el archivo, o aún no lo ha elegido con la app. */
export class AccessError extends AppError {}
/** No hay red o Google no responde: se puede repetir. */
export class NetworkError extends AppError {}
