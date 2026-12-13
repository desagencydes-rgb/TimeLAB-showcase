// The three enrolment steps: install an app, scan the QR code (or type the key), enter a code.
// The QR code is an SVG made on the server from the otpauth URI (uqr), so the secret never
// goes to a third-party service.
import { getTranslations } from 'next-intl/server';
import type { Enrolment } from '../index';

export async function EnrolPanel({ enrolment }: { enrolment: Enrolment }) {
  const t = await getTranslations('mfa.enrol');
  const grouped = enrolment.secret.match(/.{1,4}/g)?.join(' ') ?? enrolment.secret;
  return (
    <ol className="space-y-3 text-small">
      <li>
        <span className="font-semibold">1.</span> {t('step1')}
      </li>
      <li className="space-y-2">
        <div>
          <span className="font-semibold">2.</span> {t('step2')}
        </div>
        <div
          className="mx-auto w-44 rounded-ctl border border-line bg-white p-1"
          role="img"
          aria-label="QR code"
          // Our own SVG, generated on the server from data we control.
          dangerouslySetInnerHTML={{ __html: enrolment.qrSvg }}
        />
        <div className="text-sub">{t('manual')}</div>
        <code
          data-testid="totp-secret"
          className="block break-all rounded-ctl border border-line bg-bg px-2 py-1 text-center font-mono"
        >
          {grouped}
        </code>
      </li>
      <li>
        <span className="font-semibold">3.</span> {t('step3')}
      </li>
    </ol>
  );
}
