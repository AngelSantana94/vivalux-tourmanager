// Ajustes fijos de las reglas de facturación.

/**
 * Precio de UNA radio (€) cuando el operador no tiene fila de radio en el
 * Directorio. El guía se queda con todo (en efectivo): no entrega comisión.
 */
export const RADIO_PRICE = 2;

/** true = cada back-up asignado también cobra y suma comisión. */
export const BILL_BACKUPS = true;

/**
 * Orden de los tours de una misma fecha y franja en las tablas (y desempate
 * entre tours donde el guía tiene el MISMO rol):
 *   true  = primero el que tiene tarifa, luego el finalizado, luego el efectivo
 *           (para no perder la comisión que el guía tiene que entregar) y por
 *           último el ID de servicio.
 *   false = literalmente el primero de la lista (por ID de servicio).
 */
export const SLOT_PREFERENCE = true;

/**
 * Desde esta fecha las tarifas se buscan por ciudad + tipo de tour. Los meses
 * anteriores siguen con el método antiguo (producto) para no mover importes
 * ya cerrados.
 */
export const TYPE_RATES_FROM = "2026-11-01";
