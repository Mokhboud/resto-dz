import nodemailer, { type Transporter } from 'nodemailer';
import { logger } from '../config/logger';

/** Base URL of the website: emailed links open pages there, not API routes */
const siteUrl = () =>
  (
    process.env.FRONTEND_URL ||
    (process.env.NODE_ENV === 'production'
      ? 'https://resto-dz-frontend.onrender.com'
      : 'http://localhost:5173')
  ).replace(/\/+$/, '');

export const EMAIL_LANGUAGES = ['fr', 'ar', 'en'] as const;
export type EmailLanguage = (typeof EMAIL_LANGUAGES)[number];

type EmailText = Record<'subject' | 'title' | 'intro' | 'button' | 'expires' | 'ignore', string>;

const TEXTS: Record<EmailLanguage, { hello: string; verify: EmailText; reset: EmailText }> = {
  fr: {
    hello: 'Bonjour',
    verify: {
      subject: 'Confirmez votre adresse e-mail - Resto DZ',
      title: 'Bienvenue sur Resto DZ !',
      intro: 'Confirmez votre adresse e-mail pour terminer votre inscription.',
      button: 'Confirmer mon adresse',
      expires: 'Ce lien est valable 24 heures.',
      ignore: 'Si vous n’avez pas créé ce compte, ignorez cet e-mail.',
    },
    reset: {
      subject: 'Réinitialisez votre mot de passe - Resto DZ',
      title: 'Nouveau mot de passe',
      intro: 'Vous avez demandé à changer votre mot de passe. Cliquez sur le bouton pour en choisir un nouveau.',
      button: 'Choisir un mot de passe',
      expires: 'Ce lien est valable 1 heure.',
      ignore: 'Si vous n’avez rien demandé, ignorez cet e-mail. Votre mot de passe ne change pas.',
    },
  },
  ar: {
    hello: 'مرحبًا',
    verify: {
      subject: 'تأكيد بريدك الإلكتروني - Resto DZ',
      title: 'أهلًا بك في دليل مطاعم الجزائر!',
      intro: 'أكّد بريدك الإلكتروني لإكمال تسجيلك.',
      button: 'تأكيد البريد الإلكتروني',
      expires: 'هذا الرابط صالح لمدة 24 ساعة.',
      ignore: 'إذا لم تنشئ هذا الحساب، فتجاهل هذه الرسالة.',
    },
    reset: {
      subject: 'إعادة تعيين كلمة المرور - Resto DZ',
      title: 'كلمة مرور جديدة',
      intro: 'لقد طلبت تغيير كلمة المرور. اضغط على الزر لاختيار كلمة مرور جديدة.',
      button: 'اختيار كلمة المرور',
      expires: 'هذا الرابط صالح لمدة ساعة واحدة.',
      ignore: 'إذا لم تطلب ذلك، فتجاهل هذه الرسالة. لن تتغير كلمة المرور.',
    },
  },
  en: {
    hello: 'Hello',
    verify: {
      subject: 'Confirm your email address - Resto DZ',
      title: 'Welcome to Resto DZ!',
      intro: 'Confirm your email address to complete your registration.',
      button: 'Confirm my address',
      expires: 'This link works for 24 hours.',
      ignore: 'If you did not create this account, ignore this email.',
    },
    reset: {
      subject: 'Reset your password - Resto DZ',
      title: 'New password',
      intro: 'You asked to change your password. Click the button to choose a new one.',
      button: 'Choose a password',
      expires: 'This link works for 1 hour.',
      ignore: 'If you did not ask for this, ignore this email. Your password stays the same.',
    },
  },
};

class EmailService {
  private transporter: Transporter;

  constructor() {
    // Automated tests must not contact the real mail server
    if (process.env.NODE_ENV === 'test') {
      this.transporter = nodemailer.createTransport({ jsonTransport: true });
      return;
    }

    // Configure based on environment
    const host = process.env.SMTP_HOST || 'smtp.gmail.com';
    const port = parseInt(process.env.SMTP_PORT || '587');
    const user = process.env.SMTP_USER || '';
    const pass = process.env.SMTP_PASS || '';

    this.transporter = nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      auth: user && pass ? { user, pass } : undefined,
      // Never send the SMTP credentials over an unencrypted connection
      requireTLS: Boolean(user && pass) && port !== 465,
      // Fail quickly when the host blocks the port (Render's free plan blocks 25, 465 and 587)
      connectionTimeout: 15000,
    });
  }

  /**
   * Send verification email
   */
  async sendVerificationEmail(to: string, firstName: string, token: string, language: EmailLanguage = 'fr') {
    return this.sendAccountEmail(to, firstName, 'verify', `/verify-email?token=${token}`, language);
  }

  /**
   * Send password reset email
   */
  async sendPasswordResetEmail(to: string, firstName: string, token: string, language: EmailLanguage = 'fr') {
    return this.sendAccountEmail(to, firstName, 'reset', `/reset-password?token=${token}`, language);
  }

  private async sendAccountEmail(
    to: string,
    firstName: string,
    kind: 'verify' | 'reset',
    path: string,
    language: EmailLanguage
  ) {
    const text = TEXTS[language][kind];
    // The page opens in the language of the email, even in another browser
    const url = `${siteUrl()}${path}&lang=${language}`;

    return this.sendMail({
      to,
      subject: text.subject,
      html: `
        <div lang="${language}" dir="${language === 'ar' ? 'rtl' : 'ltr'}" style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; text-align: ${language === 'ar' ? 'right' : 'left'};">
          <h1 style="color: #ea580c;">🇩🇿 Resto DZ</h1>
          <h2>${text.title}</h2>
          <p>${TEXTS[language].hello} <bdi>${escapeHtml(firstName)}</bdi>${language === 'ar' ? '،' : ','}</p>
          <p>${text.intro}</p>
          <a href="${url}"
             style="display: inline-block; background: #ea580c; color: white; padding: 12px 24px; text-decoration: none; border-radius: 8px; margin: 16px 0;">
            ${text.button}
          </a>
          <p style="color: #666;">${text.expires}</p>
          <hr style="border: 1px solid #eee; margin: 24px 0;">
          <p style="color: #999; font-size: 12px;">${text.ignore}</p>
        </div>
      `,
    });
  }

  /**
   * Generic send mail wrapper
   */
  private async sendMail({ to, subject, html }: { to: string; subject: string; html: string }) {
    try {
      const info = await this.transporter.sendMail({
        from: `"Resto DZ" <${process.env.SMTP_FROM || 'no-reply@restodz.dz'}>`,
        to,
        subject,
        html,
      });
      logger.info(`Email sent to ${to}: ${info.messageId}`);
      return { success: true, messageId: info.messageId };
    } catch (error) {
      logger.error(`Failed to send email to ${to}: ${error}`);
      // Don't throw — email failure shouldn't break registration
            return { success: false, error: (error as Error).message };
    }
  }
}

const escapeHtml = (value: string) =>
  value.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

export const emailService = new EmailService();
export default emailService;
