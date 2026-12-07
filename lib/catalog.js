/**
 * Provider/model catalog for the member editor.
 *
 * The Harness keeps its provider surface in the active profile's cordis patch
 * (`$DSH_PROFILE_DIR/cordis.patch.yml`). The plugin must not import Harness
 * packages, so this module reads that file as text and picks out only what the
 * editor needs:
 *
 *   providers: [ { id, displayName, api, models: [ { id, name, efforts: [] } ] } ]
 *
 * Only the `providers:` block is read: provider ids (bare keys one level below
 * it), their `displayName` / `api`, the `models:` list, each model's `id` /
 * `name`, and the keys of `reasoningEfforts:`. Anything unreadable is skipped,
 * so a malformed file degrades to an empty catalog instead of throwing.
 */
import { readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join } from 'node:path'

const FILES = () => {
  const profile = process.env.DSH_PROFILE_DIR
  const dir = typeof profile === 'string' && profile.trim() !== ''
    ? profile.trim()
    : join(homedir(), '.dsh', 'profiles', 'desktop')
  return [join(dir, 'cordis.patch.yml'), join(dir, 'cordis.yml')]
}

const indentOf = line => line.length - line.trimStart().length
const isBlank = line => line.trim() === '' || line.trim().startsWith('#')
const unquote = text => text.replace(/^['"]|['"]$/g, '').trim()
const scalar = line => unquote(line.slice(line.indexOf(':') + 1))

/** Parse the provider surface out of a cordis YAML text. */
export function parseCatalog(text) {
  const providers = []
  let inProviders = false
  let providersIndent = -1
  let current = null
  let providerIndent = -1
  let inModels = false
  let modelsIndent = -1
  let model = null
  let inEfforts = false
  let effortsIndent = -1

  const startProvider = (id, indent) => {
    current = { id, displayName: id, api: '', models: [] }
    providers.push(current)
    providerIndent = indent
    inModels = false
    model = null
    inEfforts = false
  }

  for (const raw of text.split(/\r?\n/)) {
    if (isBlank(raw)) continue
    const indent = indentOf(raw)
    const line = raw.trim()

    if (/^providers:\s*$/.test(line)) {
      inProviders = true
      providersIndent = indent
      current = null
      inModels = false
      continue
    }
    if (!inProviders) continue
    if (indent <= providersIndent) {
      inProviders = false
      current = null
      inModels = false
      continue
    }

    // A provider starts at the first key level under `providers:`.
    if (!current) {
      const m = /^([A-Za-z0-9_.@-]+):\s*$/.exec(line)
      if (m && indent <= providersIndent + 4) startProvider(m[1], indent)
      continue
    }

    // Sibling provider (same indent as the current one) or the end of the block.
    if (indent <= providerIndent) {
      const m = /^([A-Za-z0-9_.@-]+):\s*$/.exec(line)
      if (m && indent === providerIndent) {
        startProvider(m[1], indent)
      } else {
        current = null
        inModels = false
      }
      continue
    }

    if (inModels) {
      if (/^-\s*id:\s*\S+/.test(line) && indent > modelsIndent) {
        const id = unquote(line.replace(/^-\s*id:\s*/, ''))
        model = { id, name: id, efforts: [] }
        current.models.push(model)
        inEfforts = false
        continue
      }
      if (inEfforts) {
        if (indent > effortsIndent) {
          const e = /^([A-Za-z0-9_-]+):/.exec(line)
          if (e && model) model.efforts.push(e[1])
          continue
        }
        inEfforts = false
      }
      if (/^reasoningEfforts:\s*$/.test(line)) {
        inEfforts = true
        effortsIndent = indent
        continue
      }
      if (model && /^name:\s*\S+/.test(line)) {
        model.name = scalar(line)
        continue
      }
      if (indent <= modelsIndent) inModels = false
      else continue
    }

    if (/^models:\s*$/.test(line)) {
      inModels = true
      modelsIndent = indent
      model = null
      continue
    }
    if (/^displayName:\s*\S+/.test(line)) {
      current.displayName = scalar(line)
      continue
    }
    if (/^api:\s*\S+/.test(line)) {
      current.api = scalar(line)
      continue
    }
  }

  return providers.filter(p => p.models.length > 0)
}

/** Read the catalog; never throws, returns an empty list when unreadable. */
export async function readCatalog() {
  const sources = []
  for (const file of FILES()) {
    try {
      const text = await readFile(file, 'utf8')
      const providers = parseCatalog(text)
      sources.push({ file, providers: providers.length })
      if (providers.length > 0) return { providers, sources }
    } catch {
      // missing file: try the next one
    }
  }
  return { providers: [], sources }
}
