"""Project-first navigation, independent storage and guest collaboration."""
from pathlib import Path
from uuid import uuid4
import sys
from playwright.sync_api import sync_playwright, expect

base = 'http://127.0.0.1:4188/'
engine = sys.argv[1] if len(sys.argv)>1 else 'chromium'
work = Path('.work')
work.mkdir(exist_ok=True)
errors = []
marker = uuid4().hex[:9]

def page(browser, width, url=base):
    p = browser.new_page(viewport=dict(width=width,height=900 if width>700 else 568 if width==320 else 844),
                         locale='zh-TW', has_touch=width<700, is_mobile=width<700 and engine!='firefox')
    p.on('pageerror', lambda e: errors.append(str(e)))
    p.on('request', lambda r: errors.append('remote') if 'cloud.appwrite.io' in r.url else None)
    p.set_default_timeout(9000)
    p.goto(url)
    expect(p.locator('[data-project=new]')).to_be_enabled()
    return p

def picture(p,label):
    p.screenshot(path=str(work/f'projects-{engine}-{label}.png'))
    for selector in ['#projects','.project-width','.project-open','#modal','#project-form','.project-choices','.site-header','.hero','#settings']:
        for el in p.locator(selector).all():
            if el.is_visible():
                assert el.evaluate('el=>el.scrollWidth<=el.clientWidth+1'), (selector,label)

def close(p):
    p.click('[data-action=close]')
    expect(p.locator('#modal')).not_to_be_visible()

def login(p,email):
    p.fill('#team-email', email+'-'+marker+'@example.com')
    p.click('[data-team=login]')
    p.fill('#team-pin','123456')
    p.click('[data-team=verify]')
    expect(p.locator('#team-pin')).not_to_be_visible()

def home(p):
    p.click('[data-action=projects]')
    expect(p.locator('#projects')).to_be_visible()

def start(p,name,kind='local'):
    p.click('[data-project=new]')
    p.fill('#project-name',name)
    p.check('[name=kind][value='+kind+']')
    p.fill('#travelers','5')
    p.select_option('[name=room]','4')
    expect(p.locator('.room-preview')).to_contain_text('四人房 2 間')
    p.click('#project-form [type=submit]')

def synced(p):
    expect(p.locator('#cloud-bar')).to_have_attribute('data-state','synced',timeout=20000)

def local(browser):
    p=page(browser,320)
    picture(p,'empty')
    p.click('[data-project=quick]')
    p.click('[data-action=settings-date]')
    p.fill('[name=date]','2029-01-02')
    p.click('#settings [type=submit]')
    old=p.evaluate("localStorage.getItem('taiwan-loop.plan.1')")
    home(p)
    expect(p.locator('#project-cards')).to_contain_text('原有行程')
    name='海線 <旅行> & "週末"'
    start(p,name)
    expect(p.locator('.project-summary')).to_contain_text(name)
    p.click('[data-length="3"]')
    p.fill('[name=date]','2029-02-01')
    p.uncheck('[name=suggest]')
    picture(p,'setup')
    p.click('#settings [type=submit]')
    expect(p.locator('.day-row')).to_have_count(3)
    p.click('.day-row >> nth=0')
    expect(p.locator('.timeline li')).to_have_count(2)
    p.click('[data-action=checklist]')
    p.check('#todos input[value="0"]')
    close(p)
    p.reload()
    expect(p.locator('.hero h1')).to_have_text(name)
    home(p)
    start(p,'另一份旅程')
    close(p)
    expect(p.locator('.day-row')).to_have_count(5)
    p.click('[data-action=checklist]')
    expect(p.locator('#todos input[value="0"]')).not_to_be_checked()
    close(p)
    p.go_back()
    expect(p.locator('.project-card')).to_have_count(3)
    p.locator('.project-edit').first.click()
    p.fill('#project-name','長途旅行'*12)
    p.click('#project-form [type=submit]')
    picture(p,'many')
    p.locator('.project-open').filter(has_text=name).click()
    expect(p.locator('.day-row')).to_have_count(3)
    expect(p.locator('.date-shortcut')).to_contain_text('2029/2/1')
    p.click('[data-action=checklist]')
    expect(p.locator('#todos input[value="0"]')).to_be_checked()
    close(p)
    home(p)
    p.click('[data-project=week]')
    p.click('[data-action=save-copy]')
    p.click('[data-action=copy-project]')
    p.fill('#project-name','範例另存專案')
    p.click('#project-form [type=submit]')
    expect(p.locator('.hero h1')).to_have_text('範例另存專案')
    p.click('.save-tools')
    with p.expect_download() as saved:
        p.click('[data-file=backup]')
    close(p)
    home(p)
    p.locator('#project-import').set_input_files(saved.value.path())
    p.fill('#project-name','匯入的美食行程')
    p.click('#project-form [type=submit]')
    expect(p.locator('.day-row')).to_have_count(7)
    expect(p.locator('.day-meals')).to_have_count(7)
    p.click('.save-tools')
    p.click('#save-version button')
    close(p)
    home(p)
    p.click('[data-project=versions]')
    p.click('[data-snapshot="0"]')
    p.fill('#project-name','住宿比較')
    p.click('#project-form [type=submit]')
    p.click('#panel [data-action=nights]')
    p.locator('.booking-note [type=number]').first.fill('1111')
    close(p)
    home(p)
    p.locator('.project-open').filter(has_text='匯入的美食行程').click()
    p.click('#panel [data-action=nights]')
    expect(p.locator('.booking-note [type=number]').first).to_have_value('')
    close(p)
    assert old==p.evaluate("localStorage.getItem('taiwan-loop.plan.1')")
    p.context.close()
    print(engine,'本機多專案、換頁、舊行程、清單、住宿隱私、版本與備份匯入通過',flush=True)

def team(browser):
    p=page(browser,1366)
    start(p,'花東一起玩','group')
    login(p,'owner')
    expect(p.locator('#project-name')).to_have_value('花東一起玩')
    expect(p.locator('#travelers')).to_have_value('5')
    expect(p.locator('[value=group]')).to_be_checked()
    p.click('#project-form [type=submit]')
    expect(p.locator('#team-link')).to_be_visible()
    invitation=p.input_value('#team-link')
    assert invitation.startswith(base+'#join=')
    p.click('[data-team=copy]')
    p.click('[data-team=plan]')
    p.click('[data-length="7"]')
    p.fill('[name=date]','2029-02-10')
    p.click('#settings [type=submit]')
    synced(p)
    home(p)
    start(p,'個人雲端','private')
    expect(p.locator('#settings')).to_be_visible()
    close(p)
    synced(p)
    home(p)
    expect(p.locator('[data-project=cloud]')).to_have_count(2)
    picture(p,'cloud')
    p.locator('[data-project=cloud]').filter(has_text='花東一起玩').click()
    synced(p)
    p.click('[data-action=share]')
    p.click('[data-team=people]')
    expect(p.locator('#team-link')).to_have_value(invitation)
    close(p)
    guest=page(browser,390)
    guest.click('[data-project=join]')
    guest.fill('#project-link',base+'#trip=1234')
    guest.click('#project-form button')
    expect(guest.locator('#project-error')).to_contain_text('共編邀請')
    guest.fill('#project-link',invitation)
    guest.click('#project-form button')
    login(guest,'guest')
    guest.fill('#team-nickname','小林')
    guest.click('[data-team=join]')
    synced(guest)
    expect(guest.locator('.day-row')).to_have_count(7)
    expect(guest.locator('.party-button')).to_contain_text('5 人')
    guest.click('[data-action=settings-date]')
    guest.fill('[name=date]','2029-05-12')
    guest.click('#settings [type=submit]')
    expect(p.locator('.date-shortcut')).to_contain_text('2029/5/12')
    synced(guest)
    home(guest)
    expect(guest.locator('[data-project=cloud]')).to_have_count(1)
    expect(guest.locator('[data-project=cloud]')).to_contain_text('我加入的')
    picture(guest,'guest')
    guest.reload()
    guest.click('[data-project=cloud]')
    synced(guest)
    expect(guest.locator('.date-shortcut')).to_contain_text('2029/5/12')
    home(guest)
    guest.click('.project-nav [data-project=account]')
    guest.click('[data-team=logout]')
    expect(guest.locator('[data-project=cloud]')).to_have_count(0)
    expect(guest.locator('#projects')).not_to_contain_text('花東一起玩')
    p.context.close()
    guest.context.close()
    print(engine,'建立小組、邀請、驗證、個人雲端分離、旅伴同步、重開和登出通過',flush=True)

with sync_playwright() as pw:
    b=getattr(pw,engine).launch()
    try:
        local(b)
        team(b)
        assert not errors,errors
    except Exception:
        print(errors[:5])
        for i,ctx in enumerate(b.contexts):
            for p in ctx.pages:
                p.screenshot(path=str(work/f'projects-{engine}-error-{i}.png'))
        raise
    finally:
        b.close()
