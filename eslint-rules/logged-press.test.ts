import { RuleTester } from 'eslint'
import { describe, it } from 'vitest'
import loggedPress from './logged-press.mjs'

RuleTester.describe = describe
RuleTester.it = it
RuleTester.itOnly = it.only

const ruleTester = new RuleTester({
  languageOptions: {
    parserOptions: { ecmaFeatures: { jsx: true } },
  },
})

ruleTester.run('openpardy/logged-press', loggedPress, {
  valid: [
    { code: '<LoggedButton location="Control › Timer › Pause" onClick={pause} />' },
    { code: '<button type="submit" />' },
    { code: '<div onKeyDown={handle} />' },
    { code: '<Foo.Bar onClick={go} />' },
    {
      code: '<button onClick={copy} />',
      filename: '/repo/src/renderer/windows/logs/LogsWindow.tsx',
    },
    {
      code: '<button onClick={copy} />',
      filename: 'C:\\repo\\src\\renderer\\windows\\logs\\LogsWindow.tsx',
    },
  ],
  invalid: [
    {
      code: '<button onClick={go} />',
      filename: '/repo/src/renderer/windows/control/ControlWindow.tsx',
      errors: [{ messageId: 'useLoggedPress', data: { element: 'button' } }],
    },
    {
      code: '<div role="button" onClick={go}>x</div>',
      errors: [{ messageId: 'useLoggedPress', data: { element: 'div' } }],
    },
  ],
})
