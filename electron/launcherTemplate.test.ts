import assert from 'node:assert/strict'
import test from 'node:test'
import { readFileSync } from 'node:fs'
import path from 'node:path'

const template = readFileSync(
  path.join(
    process.cwd(),
    'deployment',
    'ubuntu',
    'spelling-adventure-update-launch',
  ),
  'utf8',
)

test('rendered launcher retains embedded deployment values', () => {
  const updateUri = "'smb://example.local/share/SpellingAdventure'"
  const analyticsUri =
    "'smb://example.local/share/SpellingAdventure/Analytics'"
  const rendered = template
    .replaceAll('__SPELLING_ADVENTURE_UPDATE_SHARE_URI__', updateUri)
    .replaceAll('__SPELLING_ADVENTURE_ANALYTICS_SMB_ROOT__', analyticsUri)

  assert.match(
    rendered,
    /embedded_update_share_uri='smb:\/\/example\.local/iu,
  )
  assert.match(
    rendered,
    /embedded_analytics_smb_root='smb:\/\/example\.local/iu,
  )
  assert.doesNotMatch(
    rendered,
    /\$embedded_update_share_uri" == 'smb:\/\/example\.local/iu,
  )
  assert.doesNotMatch(
    rendered,
    /\$embedded_analytics_smb_root" == 'smb:\/\/example\.local/iu,
  )
  assert.match(
    rendered,
    /\$embedded_update_share_uri" == __SPELLING_ADVENTURE_\*/u,
  )
})
