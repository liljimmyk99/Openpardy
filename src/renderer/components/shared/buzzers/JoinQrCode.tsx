import { t } from '../../../i18n/t'
import styles from './buzzers.module.css'

/** The join link's QR code, drawn in main as a PNG data URL. */
export function JoinQrCode({ src, size }: { readonly src: string; readonly size: number }) {
  return (
    <img
      className={styles['qr']}
      src={src}
      width={size}
      height={size}
      alt={t('display.setup.buzzer.scan')}
      draggable={false}
    />
  )
}
