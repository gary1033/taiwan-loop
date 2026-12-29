"""Public-site and local tests for food planning, dates and variable trip length."""
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

url=sys.argv[1] if len(sys.argv)>1 else 'http://127.0.0.1:8080/'
Path('.work').mkdir(exist_ok=True)
key='taiwan-loop.plan.1'

def exercise(browser,w,h):
    ctx=browser.new_context(viewport={'width':w,'height':h},is_mobile=w<700,has_touch=w<700)
    p=ctx.new_page()
    p.set_default_timeout(8000)
    p.set_default_navigation_timeout(30000)
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.on('response',lambda r:errors.append((r.url,r.status)) if r.status>399 else None)
    loc=p.locator
    dialog=loc('#modal')
    def action(name,scope=''):
        loc(f'{scope} [data-action="{name}"]:visible').first.click()
    def data():
        return p.evaluate('key=>JSON.parse(localStorage.getItem(key))',key)
    def meals():
        return [(i,key,slot) for i,d in enumerate(data()['days']) for key,slot in d.get('meals',{}).items()]
    def screenshot(label,check=True):
        p.wait_for_timeout(110)
        p.screenshot(path=f'.work/travel-{label}-{w}.png')
        if not check:return
        for selector in ['#panel','.site-header','#modal']:
            node=loc(selector)
            if node.is_visible():
                assert node.evaluate('el=>el.scrollWidth<=el.clientWidth+1'),(selector,label,w)
        box=loc('#days').bounding_box()
        assert box['x']>=-1 and box['x']+box['width']<=w+1,(label,box)
    def day(i):
        loc(f'#days [data-day="{i-1}"]').click()
    n=loc('[name=duration]')
    start=loc('[name=date]')
    end=loc('[name=until]')
    submit=loc('#settings [type=submit]')
    try:
        p.goto(url,wait_until='domcontentloaded')
        p.locator('[data-project=quick]').click(timeout=30000)
        expect(loc('.day-row')).to_have_count(5,timeout=24000)
        screenshot('home')
        action('settings-duration')
        expect(n).to_have_value('5')
        n.fill('366')
        expect(submit).to_be_disabled()
        loc('[data-length="7"]').click()
        start.fill('2028-02-27')
        expect(end).to_have_value('2028-03-04')
        end.fill('2028-02-26')
        expect(submit).to_be_disabled()
        end.fill('2028-03-06')
        expect(n).to_have_value('9')
        loc('[data-step="-1"]').click()
        n.fill('7')
        expect(end).to_have_value('2028-03-04')
        screenshot('calendar')
        submit.click()
        expect(loc('.day-row')).to_have_count(7)
        assert '2/29' in loc('.day-row').nth(2).inner_text()
        assert '3/4' in loc('.day-row').last.inner_text()
        assert len(data()['days'])==7 and data()['date']=='2028-02-27'
        screenshot('week')
        loc('#jump-day').select_option('6')
        assert '3/4' in loc('.day-heading').inner_text()
        assert loc('.pager [data-day="7"]').is_disabled()
        action('undo','#panel')
        expect(loc('.day-row')).to_have_count(5)
        action('settings-duration')
        loc('[data-length="7"]').click()
        end.fill('2028-03-04')
        expect(start).to_have_value('2028-02-27')
        submit.click()
        expect(loc('.day-row')).to_have_count(7)
        day(0)
        action('nights','#panel')
        expect(loc('.one-night')).to_have_count(6)
        assert '0 / 6 晚' in dialog.inner_text()
        action('close')
        action('foods','.sections')
        expect(loc('.candidate')).to_have_count(6)
        screenshot('foods')
        dish=loc('.dish-picker button').first
        query=dish.inner_text()
        dish.click()
        assert all(query in desc for desc in loc('.dish-name').all_inner_texts())
        action('reset')
        loc('#find').fill('液香扁食')
        assert '可能公休' in loc('.candidate').first.inner_text()
        action('detail-point')
        expect(loc('#menu-detail')).not_to_contain_text('正在讀取',timeout=14000)
        assert '週日至' not in dialog.inner_text()
        assert '週日 休息' in loc('.current-hours').inner_text()
        assert '可能公休' in dialog.inner_text()
        screenshot('holiday')
        action('include','#modal')
        action('return-day')
        assert '可能公休' in loc('.timeline .rest-day').first.inner_text()
        day(0)
        expect(loc('.rest-alert')).to_have_count(1)
        action('settings-date')
        start.fill('2028-02-28')
        submit.click()
        expect(loc('.rest-alert')).to_have_count(0)
        action('undo','#panel')
        expect(loc('.rest-alert')).to_have_count(1)
        day(1)
        action('edit')
        loc('.timeline li').filter(has_text='液香扁食').locator('[data-action=remove]').click()
        action('foods','.sections')
        loc('#find').fill('嘉義火雞肉飯')
        assert '嘉義市' in loc('.candidate-desc').first.inner_text() or '嘉義縣' in loc('.candidate-desc').first.inner_text()
        loc('#find').fill('台南牛肉湯')
        assert '台南市' in loc('.candidate-desc').first.inner_text()
        loc('#find').fill('文章牛肉湯')
        action('detail-point')
        expect(loc('#menu-detail')).not_to_contain_text('正在讀取',timeout=14000)
        assert '安平區' in dialog.inner_text() and '餐別' in dialog.inner_text()
        assert dialog.locator('[href*="restaurant_"]').count()==1
        screenshot('restaurant')
        loc('#meal-slot').select_option('4')
        action('include','#modal')
        assert '離原路線較遠' in dialog.inner_text()
        action('close')
        assert meals()==[]
        action('detail-point')
        loc('#meal-slot').select_option('4')
        action('include','#modal')
        nearer=dialog.locator('[data-action=add-nearer]')
        target=int(nearer.get_attribute('data-when'))
        assert target>0
        restaurant=nearer.get_attribute('data-id')
        nearer.click()
        assert meals()==[(target,restaurant,4)]
        assert restaurant in data()['days'][target]['via']
        action('undo','#panel')
        assert meals()==[]
        day(1)
        action('foods','.sections')
        expect(loc('#find')).to_have_value('')
        loc('#scope').select_option('台北市')
        loc('#town').select_option('中正區')
        loc('#filter').select_option('飯麵主食')
        loc('#find').fill('劉山東')
        expect(loc('.candidate')).to_have_count(1)
        assert '台北市中正區' in loc('.candidate-desc').first.inner_text()
        loc('.marker .index-pin').first.click()
        expect(dialog.locator('#modal-title')).to_contain_text('劉山東')
        assert dialog.locator('[href*="openstreetmap.org/node/"]').count()==1
        action('bookmark','#modal')
        loc('#meal-slot').select_option('2')
        action('include','#modal')
        assert meals()==[(0,'fn2876188525',2)]
        action('saved')
        expect(loc('.candidate')).to_have_count(1)
        assert loc('.place-add').is_disabled()
        action('reset')
        loc('#find').fill('阜杭豆漿')
        action('detail-point')
        loc('#meal-slot').select_option('1')
        action('include','#modal')
        expected=data()['days'][0]['via']
        assert expected.index('fn2861307508')<expected.index('fn2876188525')
        action('return-day')
        assert loc('.planned-food').count()==2
        assert loc('[data-meal="fn2861307508"]').input_value()=='1'
        loc('[data-meal="fn2876188525"]').select_option('4')
        assert (0,'fn2876188525',4) in meals()
        screenshot('lunch')
        loc('.timeline li').filter(has_text='劉山東').locator('[data-action=foods]').click()
        assert loc('#scope').input_value()=='fn2876188525'
        action('return-day')
        action('edit')
        loc('.timeline li').filter(has_text='劉山東').locator('[data-action=move]').click()
        loc('#move-list [data-dest="1"]').click()
        assert (1,'fn2876188525',4) in meals() and len(meals())==2
        action('undo','#panel')
        assert (0,'fn2876188525',4) in meals()
        day(0)
        previous=data()['days']
        assert '早餐' in loc('.day-meals').first.inner_text()
        assert '另 1 間' in loc('.day-meals').first.inner_text()
        action('settings-date')
        start.fill('2028-12-29')
        expect(end).to_have_value('2029-01-04')
        submit.click()
        assert data()['days']==previous
        action('settings-duration')
        n.fill('4')
        expect(loc('input[name=keep]')).to_be_checked()
        submit.click()
        assert len(data()['days'])==4 and len(meals())==2
        action('undo','#panel')
        assert data()['days']==previous
        action('settings-duration')
        n.fill('9')
        expect(loc('input[name=keep]')).to_be_checked()
        submit.click()
        assert len(data()['days'])==9 and len(meals())==2
        assert data()['date']=='2028-12-29'
        action('share')
        share=loc('#share-url').input_value()
        action('close')
        snapshot=data()
        p.reload(wait_until='domcontentloaded')
        expect(loc('.day-row')).to_have_count(9,timeout=20000)
        assert data()==snapshot
        p.goto(share)
        expect(loc('.shared-note')).to_be_visible()
        day(meals()[0][0]+1)
        expect(loc('[data-meal]').first).to_be_visible()
        action('home')
        action('settings')
        loc('[name="end"]').select_option(label='基隆')
        n.fill('1')
        loc('#clear-dates').click()
        assert not start.input_value() and not end.input_value()
        submit.click()
        expect(loc('.day-row')).to_have_count(1)
        assert loc('#panel [data-action=nights]').count()==0
        expect(loc('.sections [data-action=stays]')).to_be_disabled()
        assert data()==snapshot
        day(1)
        assert loc('[data-action=overnight]').count()==0
        action('foods','.sections')
        loc('#find').fill('鼎邊銼')
        expect(loc('.candidate').first).to_be_visible()
        action('include','#matches')
        if loc('[data-action=add-far]').count():action('add-far')
        action('return-day')
        assert loc('[data-meal]').count()==1
        assert data()==snapshot
        action('original')
        expect(loc('.day-row')).to_have_count(9)
        action('foods','.sections')
        action('saved')
        assert '劉山東' in loc('.candidate').first.inner_text()
        day(0)
        loc('a[href="#food-five"]').click()
        expect(loc('.shared-note')).to_contain_text('五天美食範例')
        expect(loc('.day-meals')).to_have_count(5)
        expect(loc('.stay-name')).to_have_count(4)
        assert data()==snapshot
        action('original')
        expect(loc('.day-row')).to_have_count(9)
        loc('a[href="#food-week"]').click()
        expect(loc('.day-meals')).to_have_count(7)
        expect(loc('.stay-name')).to_have_count(6)
        assert data()==snapshot
        screenshot('sample')
        action('settings-date')
        start.fill('2029-01-03')
        submit.click()
        expect(loc('.rest-alert').first).to_be_visible()
        assert data()==snapshot and '#trip=' in p.url
        action('save-copy')
        action('close')
        assert data()==snapshot
        action('save-copy')
        action('confirm-copy')
        expect(loc('.shared-note')).to_have_count(0)
        assert len(meals())==12 and data()['date']=='2029-01-03'
        action('undo','#panel')
        assert data()==snapshot
        action('settings-mode')
        loc('[name=mode][value="rail"]').check()
        expect(loc('input[name=keep]')).to_be_checked()
        submit.click()
        assert data()['mode']=='rail' and all(d['mode']=='rail' for d in data()['days'])
        assert len(meals())==2 and data()['from']=='r台北'
        action('undo','#panel')
        assert data()==snapshot
        assert not errors,errors
        print(w,h,'日期天數、跨年與閏日、美食篩選、餐別、移動、分享、一日遊通過',flush=True)
    except:
        print(w,errors,flush=True)
        screenshot('error',False)
        raise
    finally:
        ctx.close()

with sync_playwright() as engine:
    browser=engine.chromium.launch()
    for w,h in [(1440,900),(390,844),(320,568)]:
        exercise(browser,w,h)
    browser.close()
