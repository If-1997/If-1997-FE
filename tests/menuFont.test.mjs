import { readFileSync } from 'node:fs'
import { inflateSync } from 'node:zlib'
import assert from 'node:assert/strict'
import { test } from 'node:test'

test('Windows와 macOS의 메뉴 글꼴 기준선과 줄 높이가 일치한다', () => {
  const font = readFileSync(new URL('../src/assets/fonts/if97-menu.woff', import.meta.url))
  // WOFF 테이블 디렉터리에서 원본 또는 압축된 폰트 메트릭을 읽는다.
  function table(tag) {
    for (let i = 0; i < font.readUInt16BE(12); i++) {
      const entry = 44 + 20 * i
      if (font.toString('ascii',entry,entry+4) !== tag) continue
      const start = font.readUInt32BE(entry+4)
      const size = font.readUInt32BE(entry+8)
      const data = font.subarray(start,start+size)
      return size < font.readUInt32BE(entry+12) ? inflateSync(data) : data
    }
    assert.fail('누락된 테이블 ' + tag)
  }
  const os = table('OS/2')
  const hhea = table('hhea')
  const ascent = os.readInt16BE(68)
  const descent = os.readInt16BE(70)
  assert.ok(ascent > 0 && descent < 0)
  assert.equal(ascent - descent, table('head').readUInt16BE(18))
  assert.deepEqual(os.subarray(68,74),hhea.subarray(4,10))
  assert.equal(os.readUInt16BE(74),ascent)
  assert.equal(os.readUInt16BE(76),-descent)
})
