import { useState } from 'react'
import type { BuzzerServerModeView, SettingsView } from '../../../../shared/ipc'
import buttons from '../../../components/shared/buttons.module.css'
import { LoggedButton } from '../../../components/shared/logging/LoggedButton'
import { sendSettings } from '../../../hooks/useSettings'
import { t, type TranslationKey } from '../../../i18n/t'
import { useLog } from '../../../logging/LogContext'
import { useLogCommit } from '../../../logging/hooks'
import styles from '../SettingsWindow.module.css'

type BuzzerSettings = SettingsView['buzzers']

const MODES: readonly { readonly mode: BuzzerServerModeView; readonly key: TranslationKey }[] = [
  { mode: 'builtIn', key: 'settings.buzzers.server_mode.built_in' },
  { mode: 'external', key: 'settings.buzzers.server_mode.external' },
]

/**
 * The Buzzers pane (Macpardy `BuzzerSettingsPane`): phone buzzers on or off, built-in or
 * self-hosted server, the port, and the server's address and host token. Text fields commit on
 * Return or when they lose focus; main clamps and checks every value.
 */
export function BuzzerSettingsPane({ settings }: { readonly settings: BuzzerSettings }) {
  const logger = useLog()
  const disabled = !settings.enabled
  return (
    <>
      <section className={styles['section']}>
        <label className={styles['radio']}>
          <input
            type="checkbox"
            checked={settings.enabled}
            onChange={(event) => {
              logger.tap('Settings › Buzzers › Use phone buzzers')
              sendSettings({ type: 'setBuzzersEnabled', enabled: event.currentTarget.checked })
            }}
          />
          {t('settings.buzzers.enabled')}
        </label>
        <p className={styles['footer']}>{t('settings.buzzers.enabled_footer')}</p>
      </section>

      <section className={`${styles['section']} ${disabled ? styles['disabled'] : ''}`}>
        <fieldset className={styles['choices']}>
          <legend className={styles['label']}>{t('settings.buzzers.server_mode')}</legend>
          {MODES.map(({ mode, key }) => (
            <label key={mode} className={styles['radio']}>
              <input
                type="radio"
                name="serverMode"
                disabled={disabled}
                checked={settings.serverMode === mode}
                onChange={() => {
                  logger.tap(`Settings › Buzzers › Server ${mode}`)
                  sendSettings({ type: 'setBuzzerServerMode', mode })
                }}
              />
              {t(key)}
            </label>
          ))}
        </fieldset>
        <p className={styles['footer']}>{t('settings.buzzers.server_mode_footer')}</p>
      </section>

      {settings.serverMode === 'external' ? (
        <ExternalServerSection settings={settings} disabled={disabled} />
      ) : (
        <PortSection settings={settings} disabled={disabled} />
      )}
    </>
  )
}

function PortSection({
  settings,
  disabled,
}: {
  readonly settings: BuzzerSettings
  readonly disabled: boolean
}) {
  const logCommit = useLogCommit('Settings › Buzzers › Port')
  const commit = (text: string) => {
    logCommit(text)
    const port = Number.parseInt(text.trim(), 10)
    sendSettings({ type: 'setBuzzerPort', port: Number.isNaN(port) ? settings.port : port })
  }
  return (
    <section className={styles['section']}>
      <label className={styles['row']}>
        <span className={styles['label']}>{t('settings.buzzers.port')}</span>
        <input
          // Remount when main stores (and maybe clamps) the port, to show its value.
          key={settings.port}
          className={`${styles['textField']} ${styles['port']}`}
          inputMode="numeric"
          disabled={disabled}
          defaultValue={String(settings.port)}
          onBlur={(event) => {
            commit(event.currentTarget.value)
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter') commit(event.currentTarget.value)
          }}
        />
      </label>
      <p className={styles['footer']}>
        {t('settings.buzzers.port_footer', [settings.portRange.min, settings.portRange.max])}
      </p>
    </section>
  )
}

function ExternalServerSection({
  settings,
  disabled,
}: {
  readonly settings: BuzzerSettings
  readonly disabled: boolean
}) {
  const logURLCommit = useLogCommit('Settings › Buzzers › Server URL')
  const [urlDraft, setUrlDraft] = useState(settings.externalServerURL)
  // The token is typed here, sent to main once, then cleared: it is never shown again.
  const [tokenDraft, setTokenDraft] = useState('')
  const commitURL = () => {
    const trimmed = urlDraft.trim()
    if (trimmed === settings.externalServerURL) return
    logURLCommit(trimmed)
    setUrlDraft(trimmed)
    sendSettings({ type: 'setExternalServerURL', url: trimmed })
  }
  const commitToken = () => {
    if (tokenDraft.trim() === '') return
    sendSettings({ type: 'setHostToken', token: tokenDraft })
    setTokenDraft('')
  }
  const urlInvalid = urlDraft.trim() !== '' && !settings.externalServerURLValid
  const tokenDisabled = disabled || !settings.canSaveToken
  return (
    <section className={styles['section']}>
      <label className={styles['row']}>
        <span className={styles['label']}>{t('settings.buzzers.external.url')}</span>
        <input
          className={`${styles['textField']} ${styles['field']}`}
          type="url"
          spellCheck={false}
          autoComplete="off"
          disabled={disabled}
          placeholder={t('settings.buzzers.external.url_prompt')}
          value={urlDraft}
          onChange={(event) => {
            setUrlDraft(event.currentTarget.value)
          }}
          onBlur={commitURL}
          onKeyDown={(event) => {
            if (event.key === 'Enter') commitURL()
          }}
        />
      </label>
      <div className={styles['row']}>
        <label className={`${styles['row']} ${styles['field']}`}>
          <span className={styles['label']}>{t('settings.buzzers.external.token')}</span>
          <input
            className={`${styles['textField']} ${styles['field']}`}
            type="password"
            autoComplete="off"
            disabled={tokenDisabled}
            placeholder={t(
              settings.hasSavedToken
                ? 'settings.buzzers.external.token_saved'
                : 'settings.buzzers.external.token_prompt',
            )}
            value={tokenDraft}
            onChange={(event) => {
              setTokenDraft(event.currentTarget.value)
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter') commitToken()
            }}
          />
        </label>
        <LoggedButton
          location="Settings › Buzzers › Save host token"
          className={buttons['button']}
          disabled={tokenDisabled || tokenDraft.trim() === ''}
          onClick={commitToken}
        >
          {t('settings.buzzers.external.save_token')}
        </LoggedButton>
      </div>
      {settings.hasSavedToken && (
        <div className={styles['row']}>
          <LoggedButton
            location="Settings › Buzzers › Remove host token"
            className={`${buttons['button']} ${buttons['destructive']}`}
            disabled={disabled}
            onClick={() => {
              sendSettings({ type: 'removeHostToken' })
            }}
          >
            {t('settings.buzzers.external.remove_token')}
          </LoggedButton>
        </div>
      )}
      {urlInvalid && (
        <p className={styles['error']}>{t('settings.buzzers.external.url_invalid')}</p>
      )}
      {!settings.canSaveToken && (
        <p className={styles['error']}>{t('settings.buzzers.external.token_unavailable')}</p>
      )}
      <p className={styles['footer']}>{t('settings.buzzers.external.footer')}</p>
    </section>
  )
}
