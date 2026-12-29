"""Verify party size, lodging, prices and exported files in fresh profiles."""
import sys
from pathlib import Path
import pymupdf
from playwright.sync_api import sync_playwright, expect

url = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8080/'
engine = sys.argv[2] if len(sys.argv) > 2 else 'chromium'
work = Path('.work')
work.mkdir(exist_ok=True)


def exercise(browser, width, height):
    p = browser.new_page(viewport=dict(width=width,height=height), locale='zh-TW',
                         is_mobile=width < 700 and engine != 'firefox', has_touch=width < 700)
    p.set_default_timeout(15000)
    q = p.locator
    stamp = f'party-{engine}-{width}'
    errors = []
    p.on('pageerror', lambda e: errors.append(str(e)))
    loaded = []
    p.on('request', lambda r: loaded.append(r.url.split('?')[0]))

    def current():
        return p.evaluate("JSON.parse(localStorage.getItem('taiwan-loop.plan.1'))")

    def photo(name):
        p.screenshot(path=str(work / f'{stamp}-{name}.png'))
        for css in ['.site-header', '#panel', '#modal', '.trip-tools', '.party-grid', '.room-preview',
                    '.booking-note', '.night-rooms', '.night-allocation', '.group-summary']:
            for el in q(css).all():
                if el.is_visible():
                    assert el.evaluate('node=>node.scrollWidth<=node.clientWidth+1'), (css, width, name)

    def close():
        q('#modal .modal-head [data-action=close]').click()

    try:
        p.goto(url)
        p.locator('[data-project=quick]').click(timeout=30000)
        expect(q('.day-row')).to_have_count(5, timeout=30000)
        q('.party-button').click()
        people = q('#travelers')
        room = q('#party-form [name=room]')
        submit = q('#party-form [type=submit]')
        expect(people).to_have_value('1')
        expect(q('[data-party-step="-1"]')).to_be_disabled()
        for value in ['0', '100', '2.5', '']:
            people.fill(value)
            expect(submit).to_be_disabled()
        people.fill('99')
        expect(q('[data-party-step="1"]')).to_be_disabled()
        people.fill('4')
        q('[data-party-step="1"]').click()
        room.select_option('4')
        expect(q('.room-preview')).to_contain_text('四人房 2 間')
        expect(q('.room-preview')).to_contain_text('1 間住 3 人、1 間住 2 人')
        photo('preview')
        submit.click()
        expect(q('.party-button')).to_contain_text('5 人')
        q('[data-action=settings-date]').click()
        expect(people).to_have_value('5')
        q('[data-length="1"]').click()
        expect(q('#settings [name=room]')).to_be_disabled()
        expect(q('.room-preview')).to_contain_text('不需要住宿')
        q('[data-length="7"]').click()
        q('#settings [name=room]').select_option('2')
        people.fill('7')
        q('#settings [name=date]').fill('2028-02-28')
        expect(q('.room-preview')).to_contain_text('雙人房 4 間')
        photo('settings')
        q('#settings [type=submit]').click()
        p.reload()
        expect(q('.day-row')).to_have_count(7)
        original = current()
        assert original['people'] == 7 and original['room'] == 2 and original['date'] == '2028-02-28'
        p.goto(url+'#food-five')
        expect(q('.shared-note')).to_be_visible()
        q('.party-button').click()
        people.fill('5')
        room.select_option('4')
        submit.click()
        q('#panel [data-action=nights]').click()
        q('[data-night-room="1"]').select_option('2')
        q('[data-night-room="2"]').select_option('0')
        expect(q('.booking-note')).to_have_count(0)
        photo('shared')
        close()
        assert current() == original
        q('[data-action=save-copy]').click()
        q('[data-action=confirm-copy]').click()
        party = current()
        assert party['days'][1]['room'] == 2 and party['days'][2]['room'] == 0
        q('#panel [data-action=nights]').click()
        for i, text in enumerate(['2 間', '3 間', '5 床', '2 間']):
            expect(q('.night-rooms b').nth(i)).to_contain_text(text)
        for i, (mode, amount) in enumerate([('unit', '1250'), ('person', '850'), ('unit', '540'), ('total', '5100')]):
            row = q('.booking-note').nth(i)
            row.locator('.basis').select_option(mode)
            row.locator('[type=number]').fill(amount)
        q('.booking-note [type=checkbox]').first.check()
        expect(q('#night-sum')).to_contain_text('14,550')
        expect(q('#night-sum')).to_contain_text('2,910')
        photo('totals')
        q('[data-night-room="0"]').select_option('2')
        expect(q('.booking-note [type=number]').first).to_have_value('')
        expect(q('.booking-note [type=checkbox]').first).not_to_be_checked()
        q('[data-night-room="0"]').select_option('')
        expect(q('.booking-note [type=number]').first).to_have_value('1250')
        expect(q('.booking-note [type=checkbox]').first).to_be_checked()
        close()
        q('.save-tools').click()
        backup = work / (stamp + '.json')
        pdf = work / (stamp + '.pdf')
        for dest, action in [(backup, '[data-file=backup]'), (pdf, '#download-pdf')]:
            with p.expect_download(timeout=45000) as download:
                q(action).click()
            download.value.save_as(dest)
        with pymupdf.open(pdf) as book:
            assert len(book) == 6 and book.embfile_get(0) == backup.read_bytes()
            pymupdf.TOOLS.mupdf_warnings()
            for i, text in enumerate(['5 人', '四人房 2 間', '雙人房 3 間', '青旅床位 5 床', '四人房 2 間']):
                book[i].get_pixmap()
                assert not pymupdf.TOOLS.mupdf_warnings()
                content = book[i].get_text()
                assert text in content, (i, text, content[:190])
                assert '14,550' not in content and '已自行訂妥' not in content
        close()
        q('.party-button').click()
        people.fill('12')
        q('.reset-rooms input').check()
        submit.click()
        assert current()['people'] == 12 and all('room' not in d for d in current()['days'])
        q('.save-tools').click()
        q('#import-file').set_input_files(pdf)
        q('#load-version').click()
        assert current() == party
        assert not any('/vendor/appwrite/' in s or 'cloud.appwrite.io' in s for s in loaded)
        assert not errors, errors
        print(engine, width, '同行人數、分房、報價、PDF 與還原、未啟用不同步通過', flush=True)
    except Exception:
        p.screenshot(path=str(work / f'{stamp}-error.png'))
        raise
    finally:
        p.context.close()


with sync_playwright() as pw:
    client = getattr(pw, engine).launch()
    try:
        for size in [(320, 568), (390, 844), (1366, 900)]:
            exercise(client, *size)
    finally:
        client.close()
