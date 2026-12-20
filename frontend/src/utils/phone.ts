/** Number for a tel: link, without spaces or punctuation */
export const telNumber = (phone: string): string => phone.replace(/(?!^\+)\D/g, '');

/**
 * Number for a wa.me link (213 and nine digits), or null when the number is not an
 * Algerian mobile: landlines rarely have WhatsApp.
 */
export function whatsappNumber(phone: string): string | null {
  const match = /^(?:00213|213|0)([567]\d{8})$/.exec(phone.replace(/\D/g, ''));
  return match ? `213${match[1]}` : null;
}
