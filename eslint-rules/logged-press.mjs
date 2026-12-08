/**
 * openpardy/logged-press: renderer presses must go through <LoggedButton> / LoggedPressable,
 * which write the `tap:` verbose-log line (AGENTS.md › Logging). Flags `onClick` on intrinsic
 * elements (`<button onClick>`, `<div onClick>`, …). Components (`<LoggedButton onClick>`) are
 * fine. The Logs window (src/renderer/windows/logs/) is exempt.
 *
 * @type {import('eslint').Rule.RuleModule}
 */
const loggedPress = {
  meta: {
    type: 'problem',
    docs: {
      description: 'Require LoggedButton / LoggedPressable instead of onClick on HTML elements',
    },
    messages: {
      useLoggedPress:
        'Use <LoggedButton location="…"> or LoggedPressable instead of onClick on <{{element}}>, so the press is logged.',
    },
    schema: [],
  },
  create(context) {
    const filename = context.filename.replaceAll('\\', '/')
    if (filename.includes('/src/renderer/windows/logs/')) return {}
    return {
      JSXAttribute(node) {
        if (node.name.type !== 'JSXIdentifier' || node.name.name !== 'onClick') return
        const opening = node.parent
        if (opening.type !== 'JSXOpeningElement' || opening.name.type !== 'JSXIdentifier') return
        const element = opening.name.name
        const first = element.charAt(0)
        if (first !== first.toLowerCase()) return
        context.report({ node, messageId: 'useLoggedPress', data: { element } })
      },
    }
  },
}

export default loggedPress
