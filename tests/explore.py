"""End-to-end checks for the trip browser. No live OSM tiles or reservation requests."""
from pathlib import Path
import sys
from playwright.sync_api import sync_playwright, expect

url=sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:8080/'
Path('.work').mkdir(exist_ok=True)
key='taiwan-loop.plan.1'

def exercise(browser,w,h):
    context=browser.new_context(viewport={'width':w,'height':h},has_touch=w<700,is_mobile=w<700)
    p=context.new_page()
    p.set_default_timeout(8000)
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.on('response',lambda r:errors.append(str(r.url)) if r.status>399 else None)
    tiles=[]
    def fake_tile(route):
        tiles.append(route.request.url)
        route.fulfill(status=200,content_type='image/svg+xml',body='<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" fill="#bdb"/></svg>')
    p.route('https://tile.openstreetmap.org/**',fake_tile)
    d=p.locator('#modal')
    def screen(title):
        p.wait_for_timeout(150)
        p.screenshot(path=f'.work/explore-{title}-{w}.png')
        assert p.locator('#panel').evaluate('el=>el.scrollWidth<=el.clientWidth+1'), title
        if d.is_visible():
            assert d.evaluate('el=>el.scrollWidth<=el.clientWidth+1'), title
    def action(a,area=''):
        p.locator(f'{area} [data-action="{a}"]:visible').first.click()
    def day(i):
        p.locator(f'#days [data-day="{i-1}"]').click()
    def local():
        return p.evaluate('k=>JSON.parse(localStorage.getItem(k))',key)
    def check_pins():
        assert p.locator('.candidate').count()==p.locator('.marker .index-pin').count()
        failures=p.locator('.marker .index-pin').evaluate_all('''els=>els.map(el=>{
          const box=el.getBoundingClientRect()
          const hit=document.elementFromPoint(box.x+box.width/2,box.y+box.height/2)
          return !hit||el.closest('button')!==hit.closest('button')?[el.textContent,box.x,box.y,hit?.outerHTML?.slice(0,180)]:null
        }).filter(Boolean)''')
        assert not failures,failures
    try:
        p.goto(url,wait_until='domcontentloaded',timeout=30000)
        p.locator('[data-project=quick]').click(timeout=30000)
        expect(p.locator('.day-row')).to_have_count(5,timeout=20000)
        city=p.locator('.marker .city').first
        if w>=390 and not city.count():
            action('plus')
        if w>=390 or city.count():
            label=city.inner_text()
            city.click()
            expect(p.locator('#scope option:checked')).to_contain_text('屏東' if label=='恆春' else label)
            expect(p.locator('.candidate').first).to_be_visible()
            p.locator('#days [data-day="-1"]').click()
        action('sights')
        expect(p.locator('.candidate')).to_have_count(6)
        screen('sights')
        check_pins()
        p.locator('.marker .index-pin').first.click()
        expect(d.locator('#guide-detail')).not_to_contain_text('正在讀取',timeout=15000)
        assert '暫時無法載入' not in d.inner_text()
        action('bookmark','#modal')
        action('close')
        action('saved')
        expect(p.locator('.candidate')).to_have_count(1)
        action('reset')
        p.locator('#scope').select_option('花蓮縣')
        p.locator('#town').select_option('花蓮市')
        p.locator('#filter').select_option('藝文歷史')
        assert p.locator('.candidate').count()>=1
        assert all('花蓮縣花蓮市' in card for card in p.locator('.candidate').all_inner_texts())
        p.locator('#find').fill('松園別館')
        expect(p.locator('.candidate-name')).to_have_count(1)
        action('detail-point')
        expect(d.locator('#guide-detail')).not_to_contain_text('正在讀取',timeout=15000)
        screen('spot')
        action('include','#modal')
        expect(p.locator('.place-add')).to_be_disabled()
        action('return-day')
        assert '松園別館' in p.locator('.timeline').inner_text()
        rows=p.locator('.timeline li')
        row=rows.filter(has_text='松園別館')
        row.locator('[data-action=nearby]').click()
        assert '松園別館' in p.locator('#scope option:checked').inner_text()
        action('next-page')
        expect(p.locator('#matches .pager span')).to_contain_text('2 /')
        action('prev-page')
        action('stays','.sections')
        expect(p.locator('.district-layer')).to_be_visible(timeout=18000)
        assert not tiles
        check_pins()
        screen('stays')
        action('services')
        for label in ['自助洗衣','自行車友善','近台鐵站']:
            d.locator(f'[value="{label}"]').check()
        screen('filters')
        assert ' 0 間' not in d.locator('#apply-filters').inner_text()
        d.locator('#apply-filters').click()
        assert len(p.locator('.candidate').all())>0
        assert all('車站 · 直線' in txt for txt in p.locator('.candidate').all_inner_texts())
        action('detail-point')
        assert '自行車友善' in d.inner_text() and '自助洗衣' in d.inner_text()
        assert '沿線台鐵' in d.inner_text()
        assert d.locator('[href^="tel:"]').count()==1
        assert d.locator('[href*="taiwanstay.net.tw"]').count()==1
        action('bookmark','#modal')
        screen('stay')
        action('choose-stay','#modal')
        first=local()['days'][0]['stay']
        action('reset')
        p.locator('.place-add:enabled').first.click()
        action('confirm-stay','#modal')
        assert first!=local()['days'][0]['stay']
        action('undo','#panel')
        assert first==local()['days'][0]['stay']
        action('drop-stay','#panel')
        assert 'stay' not in local()['days'][0]
        action('undo','#panel')
        assert first==local()['days'][0]['stay']
        assert p.locator('#days button').count()==5
        action('detail-point','.chosen')
        d.locator('[data-action="nearby"][data-when="1"]').click()
        expect(p.locator('#days [data-day="1"]')).to_have_attribute('aria-pressed','true')
        assert p.locator('#scope').input_value()==first
        expect(p.locator('.candidate').first).to_be_visible()
        action('stays','.sections')
        for i in range(2,5):
            day(i)
            p.locator('.place-add:enabled').first.click()
            assert local()['days'][i-1]['stay'].startswith('h')
        names=[p.locator('.chosen span').inner_text()]
        for i in range(3,0,-1):
            day(i)
            names.insert(0,p.locator('.chosen span').inner_text())
        assert len(set(names))==4
        screen('night')
        action('nights')
        costs=d.locator('input[type=number]')
        expect(costs).to_have_count(4)
        costs.nth(0).fill('-5')
        expect(d.locator('#night-sum')).to_contain_text('金額未儲存')
        costs.nth(0).fill('790')
        costs.nth(2).fill('1234')
        d.locator('input[type=checkbox]').nth(2).check()
        expect(d.locator('#night-sum')).to_contain_text('已訂 1 / 4 晚')
        expect(d.locator('#night-sum')).to_contain_text('已填 2 晚 · NT$ 2,024')
        screen('summary')
        action('close')
        action('streets')
        expect(p.locator('img.leaflet-tile-loaded').first).to_be_visible(timeout=8000)
        assert tiles
        action('streets')
        action('return-day')
        expect(p.locator('.spot').last).to_contain_text(names[0])
        assert '東大門夜市' in p.locator('.spot').nth(-2).inner_text()
        for i in range(2,6):
            day(i)
            assert names[i-2] in p.locator('.spot').first.inner_text()
        day(0)
        screen('loop')
        assert p.locator('.stay-name').count()==4
        action('share')
        shared=d.locator('#share-url').input_value()
        action('close')
        before=local()
        assert all('cost' not in str(row) and 'booked' not in str(row) for row in before['days'])
        p.reload(wait_until='domcontentloaded',timeout=25000)
        expect(p.locator('.stay-name')).to_have_count(4,timeout=20000)
        action('nights','#panel')
        expect(d.locator('#night-sum')).to_contain_text('2,024')
        action('close')
        action('stays','.sections')
        action('saved')
        expect(p.locator('.candidate')).to_have_count(1)
        action('reset')
        p.locator('#scope').select_option('新竹縣')
        assert '尚未收錄' in p.locator('.no-results').inner_text()
        assert p.locator('.marker .index-pin,.marker .number-dot').count()==0
        assert 'hoci_city1' in p.locator('.guide-foot a').get_attribute('href')
        action('all')
        expect(p.locator('#found')).to_contain_text('195 間')
        p.locator('#days [data-day="-1"]').click()
        p.goto(shared,wait_until='domcontentloaded')
        expect(p.locator('.shared-note')).to_be_visible(timeout=15000)
        action('nights','#panel')
        assert d.locator('input').count()==0
        assert '2,024' not in d.inner_text()
        action('close')
        day(1)
        expect(p.locator('.spot').last).to_contain_text(names[0])
        assert '松園別館' in p.locator('.timeline').inner_text()
        action('drop-stay')
        assert before==local()
        assert p.url!=shared
        action('original')
        expect(p.locator('.stay-name')).to_have_count(4)
        action('sights')
        p.locator('#find').fill('鵝鑾鼻')
        action('include','#matches')
        assert '離原路線較遠' in d.inner_text()
        action('close')
        assert before==local()
        action('return-day')
        action('drop-stay','#panel')
        action('overnight')
        d.locator('[type=search]').fill('新營車站')
        d.locator('#results button').first.click()
        action('stays','.sections')
        expect(p.locator('.further-stays')).to_contain_text('20 公里內')
        expect(p.locator('.further-stays a')).to_contain_text('台南市')
        expect(p.locator('.candidate')).to_have_count(3)
        screen('further')
        check_pins()
        p.locator('.place-add:enabled').first.click()
        expect(d).to_contain_text('距新營車站直線')
        action('close')
        assert 'stay' not in local()['days'][0]
        assert not errors, errors
        print(f'{w} × {h} 互動流程通過，分享連結含四晚，私有紀錄獨立，地圖標記可點選')
    except:
        screen('error')
        print(w,errors)
        raise
    finally:
        context.close()

with sync_playwright() as engine:
    browser=engine.chromium.launch()
    for w,h in [(1440,900),(390,844),(320,568)]:
        exercise(browser,w,h)
    browser.close()
