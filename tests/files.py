"""Download and reopen real itineraries in isolated Playwright profiles."""
import json
import sys
from pathlib import Path

import pymupdf
from playwright.sync_api import expect, sync_playwright

url = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8080/'
engine = sys.argv[2] if len(sys.argv) > 2 else 'chromium'
work = Path('.work')
work.mkdir(exist_ok=True)
key = 'taiwan-loop.plan.1'


def profile(browser, width, height, errors):
    mobile = width < 700
    context = browser.new_context(viewport={'width': width, 'height': height}, locale='zh-TW',
                                  has_touch=mobile, is_mobile=mobile and engine != 'firefox')
    p = context.new_page()
    p.set_default_timeout(12000)
    p.set_default_navigation_timeout(40000)
    p.on('pageerror', lambda e: errors.append(str(e)))
    p.on('response', lambda r: errors.append((r.url, r.status)) if r.status >= 400 else None)
    return p


def current(p):
    return p.evaluate('key=>JSON.parse(localStorage.getItem(key))', key)


def check_width(p):
    for selector in ['.site-header', '#modal', '#trip-files', '#version-list', '.version-row', '.pdf-ready']:
        for el in p.locator(selector).all():
            if el.is_visible():
                assert el.evaluate('el=>el.scrollWidth<=el.clientWidth+1'), selector


def validate_book(pdf, backup):
    with pymupdf.open(pdf) as d:
        assert len(d) == 8 and d.embfile_names() == ['taiwan-loop.json']
        assert d.embfile_get(0) == backup.read_bytes()
        code = json.loads(d.embfile_get(0))['route']
        assert d[0].get_links()[0]['uri'] == url + '#trip=' + code
        assert [i['page'] for i in d[0].get_links() if 'page' in i] == list(range(1, 8))
        pymupdf.TOOLS.mupdf_warnings()
        text = ''
        for page in d:
            page.get_pixmap()  # Text extraction alone misses invalid TrueType glyph outlines.
            assert not pymupdf.TOOLS.mupdf_warnings(), page.number
            assert abs(page.rect.width - 595.28) < .1 and abs(page.rect.height - 841.89) < .1
            body = page.get_text()
            assert '環島日和' in body and '\ufffd' not in body and '\0' not in body
            if page.number:
                assert f'DAY {page.number:02d}' in body
                links = page.get_links()
                assert links[-1]['page'] == 0
                assert sum(i.get('uri', '').startswith('https://www.google.com/maps/') for i in links) >= 2
            text += body
        for s in ['2028/2/28', '2/29', '12:30', '公正包子', '美食 12 處', '住宿 6 晚', '08:30']:
            assert s in text, s
        for s in ['7654321', '私人存檔', '已自行訂妥']:
            assert s not in text and s.encode() not in backup.read_bytes()
        return code


def exercise(browser, width, height):
    errors = []
    p = profile(browser, width, height, errors)
    loc = p.locator
    stamp = f'files-{engine}-{width}'

    def button(action):
        loc(f'[data-action="{action}"]:visible').first.click()

    def dialog():
        loc('.save-tools').click()
        expect(loc('#download-pdf')).to_be_visible()
        check_width(p)

    def download(selector, suffix):
        with p.expect_download(timeout=45000) as result:
            loc(selector).click()
        dest = work / (stamp + suffix)
        assert result.value.suggested_filename.endswith(suffix)
        result.value.save_as(dest)
        return dest

    def close():
        loc('#modal .modal-head [data-action=close]').click()
        expect(loc('#modal')).not_to_be_visible()

    try:
        urls = []
        p.on('request', lambda r: urls.append(r.url))
        p.goto(url + '#food-week')
        expect(loc('.day-row')).to_have_count(7, timeout=30000)
        button('settings-date')
        loc('#settings [name=date]').fill('2028-02-28')
        loc('#settings [type=submit]').click()
        assert current(p) is None
        dialog()
        expect(loc('.file-state')).to_contain_text('分享副本')
        close()
        button('save-copy')
        button('confirm-copy')
        expected = current(p)
        assert expected['date'] == '2028-02-28'
        loc('#panel [data-action=nights]').click()
        loc('#night-plan [type=number]').first.fill('7654321')
        loc('#night-plan [type=checkbox]').first.check()
        close()
        button('share')
        loc('.share-export').click()
        expect(loc('.file-state')).to_contain_text('已自動儲存')
        title = '私人存檔 <週末> "環島" & 家人'
        loc('#version-name').fill(title)
        loc('#save-version button').click()
        expect(loc('.version-load b')).to_have_text(title)
        assert not any('/vendor/pdf/' in s or s.endswith('/book.js') for s in urls)
        backup = download('[data-file=backup]', '.json')
        pdf = download('#download-pdf', '.pdf')
        expect(loc('.pdf-ready')).to_contain_text('再次下載')
        code = validate_book(pdf, backup)
        check_width(p)
        p.screenshot(path=str(work / (stamp + '.png')))
        loc('[data-file=manage]').click()
        loc('#rename-file').fill('家庭旅行' * 12)
        loc('#rename-version button').click()
        expect(loc('.version-load b')).to_have_text('家庭旅行' * 12)
        check_width(p)
        close()
        button('settings-date')
        loc('#settings [name=date]').fill('2029-03-04')
        loc('#settings [type=submit]').click()
        changed = current(p)
        assert changed['date'] == '2029-03-04'
        p.reload()
        expect(loc('.day-row')).to_have_count(7, timeout=30000)
        assert current(p) == changed
        dialog()
        loc('.version-load').click()
        expect(loc('.file-info')).to_contain_text('2028/2/28')
        assert current(p) == changed
        loc('#load-version').click()
        assert current(p) == expected
        button('undo')
        assert current(p) == changed
        dialog()
        for corrupt in [b'{}', b'%PDF-1.7\n%%EOF']:
            loc('#import-file').set_input_files({'name': 'bad.pdf', 'mimeType': 'application/pdf', 'buffer': corrupt})
            expect(loc('#pdf-progress')).to_contain_text('讀不到')
            assert current(p) == changed
        loc('#import-file').set_input_files(pdf)
        loc('.sub-action[data-file=back]').click()
        assert current(p) == changed
        for confirm in [False, True]:
            loc('[data-file=manage]').click()
            loc('#remove-version').click()
            if confirm:
                loc('#confirm-delete').click()
            else:
                loc('[data-file=back]').click()
                expect(loc('.version-row')).to_have_count(1)
        expect(loc('.version-row')).to_have_count(0)
        assert current(p) == changed
        p.goto(url + '#trip=' + code)
        expect(loc('.shared-note')).to_be_visible()
        assert current(p) == changed
        dialog()
        loc('#save-version button').click()
        expect(loc('.version-row')).to_have_count(1)
        assert current(p) == changed
        p.context.close()

        # Import the downloads into a profile with no shared browser data.
        p = profile(browser, width, height, errors)
        loc = p.locator
        p.goto(url)
        p.locator('[data-project=quick]').click(timeout=30000)
        expect(loc('.day-row')).to_have_count(5, timeout=30000)
        assert current(p) is None
        for path in [pdf, backup]:
            dialog()
            expect(loc('.version-row')).to_have_count(0)
            before = current(p)
            loc('#import-file').set_input_files(path)
            expect(loc('.file-info')).to_contain_text('美食 12 處')
            assert current(p) == before
            loc('#load-version').click()
            assert current(p) == expected
            p.reload()
            expect(loc('.day-row')).to_have_count(7, timeout=30000)
            assert current(p) == expected
            loc('#panel [data-action=nights]').click()
            expect(loc('#night-plan [type=number]').first).to_have_value('')
            expect(loc('#night-plan [type=checkbox]').first).not_to_be_checked()
            close()
            button('settings-date')
            loc('#settings [name=date]').fill('2029-03-04')
            loc('#settings [type=submit]').click()
            assert current(p) == changed
        assert not errors, errors
        print(engine, width, 'PDF 字型、附件、地圖、版本管理、復原、跨裝置匯入、隱私通過', flush=True)
    except Exception:
        if not p.is_closed():
            p.screenshot(path=str(work / (stamp + '-error.png')))
        print(stamp, errors, flush=True)
        raise
    finally:
        p.context.close()


def no_storage(browser):
    errors = []
    p = profile(browser, 390, 844, errors)
    p.add_init_script("""Object.defineProperty(window,'localStorage',{get(){throw Error('blocked')}})""")
    p.goto(url)
    p.locator('[data-project=quick]').click(timeout=30000)
    loc = p.locator
    expect(loc('.day-row')).to_have_count(5, timeout=30000)
    loc('.save-tools').click()
    expect(loc('#save-version button')).to_be_disabled()
    expect(loc('#file-result')).to_contain_text('未能寫入')
    loc('#import-file').set_input_files(work / f'files-{engine}-390.pdf')
    loc('#load-version').click()
    expect(loc('#load-version')).to_contain_text('網址副本')
    loc('#load-version').click()
    expect(loc('.day-row')).to_have_count(7)
    assert '#trip=' in p.url
    loc('.save-tools').click()
    with p.expect_download() as result:
        loc('[data-file=backup]').click()
    assert result.value.path().read_bytes() == (work / f'files-{engine}-390.json').read_bytes()
    assert not errors, errors
    p.context.close()
    print(engine, '停用瀏覽器儲存時可用網址開啟及下載備份', flush=True)


def interrupted(browser):
    errors = []
    p = profile(browser, 390, 844, errors)
    # Keep localStorage readable but simulate exhausted space. Exercise the
    # synchronous PDF library path on devices without background workers.
    p.add_init_script("""window.Worker=undefined
      Storage.prototype.setItem=()=>{throw new DOMException('full','QuotaExceededError')}""")
    p.context.route('**/LoopTC.ttf', lambda route: route.abort())
    p.goto(url)
    p.locator('[data-project=quick]').click(timeout=30000)
    loc = p.locator
    expect(loc('.day-row')).to_have_count(5, timeout=30000)
    loc('[data-action=settings-date]').click()
    loc('#settings [name=date]').fill('2028-02-28')
    loc('#settings [type=submit]').click()
    assert current(p) is None
    loc('.save-tools').click()
    expect(loc('.file-state')).to_contain_text('尚未自動儲存')
    loc('#save-version button').click()
    expect(loc('#file-result')).to_contain_text('未能寫入')
    expect(loc('.version-row')).to_have_count(0)
    loc('#download-pdf').click()
    expect(loc('#pdf-progress')).to_contain_text('無法產生 PDF')
    expect(loc('#download-pdf')).to_be_enabled()
    with p.expect_download() as result:
        loc('[data-file=backup]').click()
    backup = result.value.path().read_bytes()
    p.context.unroute('**/LoopTC.ttf')
    with p.expect_download(timeout=35000) as retry:
        loc('#download-pdf').click()
    with pymupdf.open(stream=retry.value.path().read_bytes(), filetype='pdf') as doc:
        assert doc.embfile_get(0) == backup
        assert '2028/2/28' in doc[0].get_text()
    assert current(p) is None and not errors, errors
    p.context.close()
    print(engine, '空間不足或字型載入中斷時仍能備份，恢復連線後可重試 PDF', flush=True)


with sync_playwright() as pw:
    browser = getattr(pw, engine).launch()
    for size in [(1440, 900), (390, 844), (320, 568)]:
        exercise(browser, *size)
    no_storage(browser)
    interrupted(browser)
    browser.close()
