// The join link as a QR code (Macpardy `QRCodeGenerator`), as a PNG data URL the Control and
// Display windows show in an <img>. The CSP already allows `data:` images.

import QRCode from 'qrcode'

/** Error correction M, as in Macpardy; a 2-module quiet zone, the windows add white around it. */
export function qrDataUrl(text: string): Promise<string> {
  return QRCode.toDataURL(text, {
    errorCorrectionLevel: 'M',
    margin: 2,
    width: 640,
    color: { dark: '#000000', light: '#ffffff' },
  })
}
