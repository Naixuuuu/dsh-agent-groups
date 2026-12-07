/**
 * Catalog parser smoke test.
 *
 * Guards the two things the member editor depends on: that all providers in the
 * `providers:` block are found (sibling providers share an indent, so a naive
 * parser stops after the first one), and that a malformed file degrades to an
 * empty catalog instead of throwing.
 *
 *   node test/catalog-smoke.mjs
 */
import { parseCatalog } from '../lib/catalog.js'

let pass = 0
let fail = 0
function check(name, ok) {
  if (ok) {
    pass += 1
    console.log('PASS ' + name)
  } else {
    fail += 1
    console.log('FAIL ' + name)
  }
}

const SAMPLE = `
- id: llm-pi-ai
  name: "@deepseek-ai/dsh-llm-pi-ai"
  config:
    providers:
      runapi:
        displayName: RunAPI
        apiKeyEnv: RUNAPI_API_KEY
        api: openai-responses
        models:
          - id: gpt-6.2-sol
            name: GPT-6.2 Sol
            input: [ text, image ]
            reasoningEfforts:
              low: low
              high: high
          - id: gemini-4-argon
            name: Gemini 4 Argon
            input: [ text, image ]
      runapi-chat:
        displayName: RunAPI (Chat)
        api: openai-completions
        models:
          - id: gemini-4-hydrogen
            name: Gemini 4 Hydrogen
            reasoningEfforts:
              low: low
              medium: medium
      runapi-claude:
        displayName: RunAPI (Claude)
        api: anthropic-messages
        models:
          - id: claude-opus-5-5
            name: Claude Opus 5.5
    others:
      notAProvider:
        models:
          - id: should-not-appear
`

const providers = parseCatalog(SAMPLE)
const ids = providers.map(p => p.id)

check('finds every sibling provider', JSON.stringify(ids) === JSON.stringify(['runapi', 'runapi-chat', 'runapi-claude']))
check('stops at the end of the providers block', !ids.includes('notAProvider'))
check('keeps display names', providers[0].displayName === 'RunAPI' && providers[1].displayName === 'RunAPI (Chat)')
check('keeps api kind', providers[2].api === 'anthropic-messages')
check('lists models per provider', providers[0].models.length === 2 && providers[2].models.length === 1)
check('keeps model names', providers[0].models[0].name === 'GPT-6.2 Sol')
check('reads reasoning efforts', JSON.stringify(providers[0].models[0].efforts) === JSON.stringify(['low', 'high']))
check('efforts stop at the next model', JSON.stringify(providers[1].models[0].efforts) === JSON.stringify(['low', 'medium']))
check('model without efforts is empty', JSON.stringify(providers[0].models[1].efforts) === JSON.stringify([]))

check('empty input is safe', parseCatalog('').length === 0)
check('garbage input is safe', parseCatalog('providers:\n  ???\n# nothing\n').length === 0)

console.log('\n' + pass + '/' + (pass + fail) + ' passed')
process.exit(fail === 0 ? 0 : 1)
