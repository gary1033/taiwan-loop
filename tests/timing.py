"""Exercise the public or local trip clock in fresh Chromium contexts."""
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

url = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8080/'
Path('.work').mkdir(exist_ok=True)
key = 'taiwan-loop.plan.1'


def run(browser, width, height):
    mobile = width < 700
    engine = browser.browser_type.name
    context = browser.new_context(viewport={'width': width, 'height': height},
                                  is_mobile=mobile and engine != 'firefox', has_touch=mobile, locale='zh-TW')
    page = context.new_page()
    page.set_default_timeout(6500)
    page.set_default_navigation_timeout(30000)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('response', lambda r: errors.append((r.url, r.status)) if r.status >= 400 else None)
    loc = page.locator
    scope = loc('#clock-scope')
    live = loc('#clock-live')
    save = loc('#clock-form [type=submit]')
    start = loc('#clock-form [name=start]')
    end = loc('#clock-form [name=end]')

    def act(name, area=''):
        loc(f'{area} [data-action="{name}"]:visible').first.click()

    def data():
        return page.evaluate('key=>JSON.parse(localStorage.getItem(key))', key)

    def shoot(name):
        page.screenshot(path=f'.work/timing-{engine}-{name}-{width}.png')
        for selector in ['.site-header', '#days', '#panel', '#modal', '.clock-scroll', '#clock-live', '.clock-footer']:
            el = loc(selector)
            if el.is_visible():
                assert el.evaluate('el=>el.scrollWidth<=el.clientWidth+1'), (selector, width, name)
        if save.is_visible():
            box = save.bounding_box()
            assert box['y'] + box['height'] <= height + 1, (name, box)
            assert save.evaluate('el=>el.scrollWidth===el.clientWidth')
            assert start.evaluate('el=>el.clientWidth>=140'), (name, start.bounding_box())

    def close():
        act('close', '#modal')
        expect(loc('#modal')).not_to_be_visible()

    def overview():
        loc('#days [data-day="-1"]').click()

    def day(n):
        loc('.day-row').nth(n - 1).click()
        expect(loc('.day-heading')).to_contain_text('DAY ' + str(n))

    def row(text):
        return loc('.timeline li').filter(has_text=text).first

    try:
        page.goto(url, wait_until='domcontentloaded')
        page.locator('[data-project=quick]').click(timeout=30000)
        expect(loc('.day-row')).to_have_count(5, timeout=24000)
        expect(loc('.day-hours').first).to_contain_text('15:35')
        if mobile:
            act('fold')
            expect(loc('#map')).not_to_be_visible()
            expect(loc('.map-fold')).to_contain_text('顯示地圖')
            assert loc('#panel').bounding_box()['y'] < 170
            act('fold')
            expect(loc('#map')).to_be_visible()
            act('fold')
        else:
            expect(loc('.map-fold')).not_to_be_visible()
        original = data()
        act('time', '.timing-link')
        expect(scope).to_have_value('-1')
        expect(start).to_have_value('08:00')
        expect(end).to_have_value('20:00')
        shoot('global')
        start.fill('')
        expect(save).to_be_disabled()
        if start.evaluate("el=>el.type==='text'"):
            start.fill('37:55')
            expect(save).to_be_disabled()
        start.fill('08:00')
        loc('[name=sight]').fill('1441')
        expect(save).to_be_disabled()
        expect(live).to_contain_text('1440')
        loc('[name=sight]').fill('60')
        loc('.minutes-control:has([name=sight]) [data-nudge="15"]').click()
        expect(loc('[name=sight]')).to_have_value('75')
        start.fill('10:00')
        end.fill('18:30')
        loc('[name=meal]').fill('45')
        loc('[name=buffer]').fill('30')
        # One click even when blur of the number input also fires change.
        loc('[data-time-day="0"]').click()
        expect(scope).to_have_value('0')
        expect(start).to_have_value('10:00')
        expect(loc('[name=minutes-1]')).to_have_value('75')
        start.fill('15:00')
        loc('[name=minutes-1]').fill('92')
        expect(live).to_contain_text('23:52')
        expect(live).to_contain_text('5 小時 22 分')
        expect(loc('#earlier-start')).to_contain_text('09:38')
        assert data() == original
        loc('#time-review').scroll_into_view_if_needed()
        shoot('late')
        loc('#earlier-start').click()
        expect(start).to_have_value('09:38')
        expect(live).to_contain_text('偏緊')
        expect(live).to_contain_text('18:30')
        act('later-time')
        expect(scope).to_have_value('1')
        start.fill('07:05')
        act('earlier-time')
        expect(loc('[name=minutes-1]')).to_have_value('92')
        save.click()
        expect(loc('#modal')).not_to_be_visible()
        first = data()
        assert first['clock'] == {'start': 600, 'end': 1110, 'buffer': 30, 'meal': 45, 'sight': 75}
        assert first['days'][0]['times']['p1'] == {'minutes': 92}
        assert first['days'][1]['clock']['start'] == 425
        expect(loc('.day-hours').first).to_contain_text('09:38')
        expect(loc('.day-hours').nth(1)).to_contain_text('07:05')
        act('time', '.timing-link')
        loc('[data-unify=clock]').click()
        loc('[data-unify=times]').click()
        scope.select_option('0')
        expect(start).to_have_value('10:00')
        expect(loc('[name=minutes-1]')).to_have_value('75')
        close()
        assert data() == first
        page.reload(wait_until='domcontentloaded')
        expect(loc('.day-hours').first).to_contain_text('09:38', timeout=24000)
        if mobile:
            act('fold')
        day(1)
        expect(loc('.meal-reminder')).to_contain_text('尚未計入用餐時間')
        expect(row('蘭陽博物館').locator('.eta')).to_contain_text('10:33')
        expect(row('蘭陽博物館').locator('.leave-time')).to_contain_text('12:05')
        expect(row('蘭陽博物館').locator('.dwell')).to_contain_text('92 分')
        assert float(row('蘭陽博物館').locator('.spot').evaluate('el=>parseFloat(getComputedStyle(el).fontSize)')) >= 18
        shoot('day')
        row('蘭陽博物館').locator('.spot').click()
        expect(loc('.planned-clock')).to_contain_text('10:33')
        loc('.planned-clock').click()
        expect(scope).to_have_value('0')
        expect(loc('[name=minutes-1]')).to_be_focused()
        loc('#reset-clock').click()
        expect(start).to_have_value('10:00')
        expect(loc('[name=minutes-1]')).to_have_value('75')
        save.click()
        assert 'times' not in data()['days'][0]
        act('undo', '#panel')
        assert data() == first
        act('day-mode')
        loc('#settings [value=bike]').check(force=True)
        loc('#settings [type=submit]').click()
        expect(loc('.day-clock .pace')).to_have_class('pace over')
        expect(row('蘭陽博物館').locator('.eta')).not_to_contain_text('10:33')
        act('undo', '#panel')
        assert data() == first
        loc('.meal-reminder').click()
        loc('#find').fill('阜杭豆漿')
        act('detail-point')
        loc('#meal-slot').select_option('1')
        expect(loc('#extra-time')).to_contain_text('用餐 45 分')
        projected = loc('#extra-time strong').inner_text().split('約 ')[1].split(' 抵達')[0]
        act('include', '#modal')
        act('return-day')
        expect(loc('.meal-reminder')).to_have_count(0)
        expect(row('阜杭豆漿').locator('.eta')).to_contain_text(projected)
        act('undo', '#panel')
        assert data() == first
        overview()

        # The public demo is editable without replacing the stored route.
        page.goto(url + '#food-week')
        expect(loc('.day-row')).to_have_count(7)
        expect(loc('.timing-link')).to_contain_text('1 天需留意')
        loc('.look-issues').click()
        expect(loc('.day-heading')).to_contain_text('DAY 6')
        expect(loc('.day-clock')).to_contain_text('19:04')
        expect(loc('.day-clock')).to_contain_text('56 分')
        shoot('tight')
        overview()
        act('settings-date')
        loc('#settings [name=date]').fill('2028-03-01')
        loc('#settings [type=submit]').click()
        expect(loc('.day-row').first).to_contain_text('留意公休')
        day(1)
        row('富美活海鮮').locator('.dwell').click()
        expect(loc('#clock-estimate-3')).to_contain_text('當天可能公休')
        loc('[name=tomorrow-3]').check()
        expect(loc('#clock-estimate-3')).not_to_contain_text('當天可能公休')
        expect(live).to_contain_text('隔天')
        expect(loc('#time-review')).to_contain_text('行程和隔天出發時間重疊')
        expect(loc('#earlier-start')).to_have_count(0)
        end.fill('19:00')
        loc('[name=next]').check()
        expect(live).to_contain_text('跨天衝突')
        act('later-time')
        expect(live).to_contain_text('與前一天重疊')
        expect(loc('#time-review')).to_contain_text('前一天結束')
        save.click()
        expect(row('富美活海鮮')).not_to_contain_text('可能公休')
        expect(loc('.day-clock')).to_contain_text('跨天衝突')
        act('undo', '#panel')
        expect(row('富美活海鮮')).to_contain_text('可能公休')
        overview()
        day(3)
        lunch = row('老東台米苔目')
        expect(lunch).to_contain_text('12:08')
        expect(lunch).to_contain_text('等候 7 分')
        expect(lunch).to_contain_text('13:00')
        lunch.locator('.dwell').click()
        expect(loc('[name=minutes-2]')).to_be_focused()
        expect(loc('[name=at-2]')).to_have_value('12:15')
        shoot('meal')
        loc('[name=at-2]').fill('11:50')
        expect(live).to_contain_text('用餐晚到')
        expect(loc('#clock-estimate-2')).to_contain_text('晚到 18 分')
        expect(loc('#earlier-start')).to_contain_text('08:42')
        loc('[name=minutes-2]').fill('90')
        expect(loc('#clock-estimate-3')).to_contain_text('晚到')
        expect(loc('#time-review')).to_contain_text('只提早出發仍會有衝突')
        expect(loc('#earlier-start')).to_have_count(0)
        loc('[data-clear="2"]').click()
        expect(loc('[name=at-2]')).to_have_value('')
        expect(loc('#clock-estimate-2')).not_to_contain_text('晚到')
        loc('[name=at-2]').fill('12:20')
        loc('[name=minutes-2]').fill('40')
        expect(loc('#clock-estimate-2')).to_contain_text('等 12 分')
        expect(loc('#clock-estimate-3')).to_contain_text('13:01')
        expect(live).to_contain_text('15:46')
        save.click()
        expect(lunch).to_contain_text('用餐 40 分')
        expect(lunch).to_contain_text('等候 12 分')
        expect(lunch).to_contain_text('預計 12:20 用餐')
        lunch.scroll_into_view_if_needed()
        shoot('edited')
        assert data() == first
        act('share')
        shared = loc('#share-url').input_value()
        assert shared.startswith(url + '#trip=')
        close()
        act('edit')
        lunch.locator('[data-action=up]').click()
        expect(loc('.timeline li').nth(1)).to_contain_text('預計 12:20 用餐')
        expect(loc('.timeline li').nth(1)).to_contain_text('用餐 40 分')
        lunch.locator('[data-action=move]').click()
        loc('#move-list [data-dest="1"]').click()
        expect(lunch).to_have_count(0)
        loc('#days [data-day="1"]').click()
        expect(lunch).to_contain_text('預計 12:20 用餐')
        expect(lunch).to_contain_text('用餐 40 分')
        lunch.locator('[data-action=remove]').click()
        expect(lunch).to_have_count(0)
        act('undo', '#panel')
        expect(lunch).to_contain_text('用餐 40 分')
        assert data() == first
        page.goto(shared)
        expect(loc('.day-row')).to_have_count(7)
        expect(loc('.day-row').first).to_contain_text('3/1')
        act('time', '.timing-link')
        loc('[data-unify=times]').click()
        scope.select_option('2')
        expect(loc('[name=at-2]')).to_have_value('12:20')
        expect(loc('[name=minutes-2]')).to_have_value('60')
        close()
        day(3)
        expect(lunch).to_contain_text('用餐 40 分')
        expect(lunch).to_contain_text('等候 12 分')
        act('original')
        expect(loc('.day-row')).to_have_count(5)
        expect(loc('.day-hours').first).to_contain_text('09:38')
        assert data() == first
        act('settings-duration')
        loc('#settings [name=duration]').fill('6')
        loc('#settings [type=submit]').click()
        act('stays', '.sections')
        loc('#jump-day').select_option('4')
        expect(loc('#days [data-day="4"]')).to_have_attribute('aria-pressed', 'true')
        expect(loc('#days [data-day="4"]')).to_be_in_viewport()
        shoot('night')
        assert not errors, errors
        print(engine, width, height, '時間試算、跨夜、餐期衝突、分享及復原通過', flush=True)
    except Exception:
        page.screenshot(path=f'.work/timing-{engine}-error-{width}.png')
        print(engine, width, errors, flush=True)
        raise
    finally:
        context.close()


with sync_playwright() as pw:
    engine = sys.argv[2] if len(sys.argv) > 2 else 'chromium'
    browser = {'chromium': pw.chromium, 'webkit': pw.webkit, 'firefox': pw.firefox}[engine].launch()
    for w, h in [(1440, 900), (390, 844), (320, 568)]:
        run(browser, w, h)
    browser.close()
