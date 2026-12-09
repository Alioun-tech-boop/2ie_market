import test from 'node:test'
import assert from 'node:assert/strict'
import { escapeHtml } from './htmlEscape'

test('escapes HTML metacharacters in untrusted text before email interpolation', () => {
  assert.equal(
    escapeHtml('<img src=x onerror=alert(1)> & "hello" \'world\''),
    '&lt;img src=x onerror=alert(1)&gt; &amp; &quot;hello&quot; &#39;world&#39;',
  )
})
