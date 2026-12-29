"""Appwrite Web SDK and an in-memory server. Never touch a hosted project."""
from pathlib import Path
from uuid import uuid4
import sys
from playwright.sync_api import sync_playwright, expect

url = 'http://127.0.0.1:4188/'
engine = sys.argv[1] if len(sys.argv) > 1 else 'chromium'
work = Path('.work')
work.mkdir(exist_ok=True)
errors = []
pages = []
key = 'taiwan-loop.plan.1'


def device(browser, width, link=url):
    h = 920 if width > 850 else (568 if width == 320 else 844)
    context = browser.new_context(viewport={'width': width, 'height': h}, locale='zh-TW',
                         is_mobile=width < 700 and engine != 'firefox', has_touch=width < 700)
    p = context.new_page()
    pages.append(p)
    p.set_default_timeout(15000)
    p.on('pageerror', lambda e: errors.append(str(e).split('?')[0]))
    p.on('request', lambda r: errors.append('unexpected remote request') if 'cloud.appwrite.io' in r.url else None)
    p.goto(link, wait_until='domcontentloaded')
    if '#join=' in link:
        expect(p.locator('#cloud-panel')).to_be_visible()
    elif link == url:
        expect(p.locator('[data-project=new]')).to_be_enabled()
    else:
        expect(p.locator('.day-row').first).to_be_visible()
    return p


def reload_device(p):
    p.reload()
    synced(p)


def picture(p, label):
    p.screenshot(path=str(work / f'cloud-{engine}-{label}.png'))
    for selector in ['.site-header', '#panel', '#modal', '.party-grid', '#cloud-panel', '.night-rooms', '.booking-note']:
        for el in p.locator(selector).all():
            if el.is_visible():
                assert el.evaluate('n=>n.scrollWidth<=n.clientWidth+1'), (selector, label)


def team(p, op):
    p.locator(f'[data-team="{op}"]').first.click()


def close(p):
    p.locator('#modal .modal-head [data-action="close"]').click()
    expect(p.locator('#modal')).not_to_be_visible()


def login(p, email, new=True):
    if not p.locator('#cloud-panel').is_visible():
        p.locator('.sync-button').click()
    expect(p.locator('.demo-tip')).to_contain_text('本機測試環境')
    p.locator('#team-email').fill(email)
    if new:
        picture(p, 'email')
    team(p, 'login')
    expect(p.locator('.code-phrase')).to_contain_text('Taiwan Loop')
    expect(p.locator('[data-team=resend]')).to_be_disabled()
    field = p.locator('#team-pin')
    if new:
        field.fill('000000')
        team(p, 'verify')
        expect(p.locator('#team-message')).to_contain_text('不符')
        picture(p, 'verify')
    field.fill('123456')
    field.press('Enter')
    expect(field).not_to_be_visible(timeout=20000)


def synced(p):
    expect(p.locator('#cloud-bar')).to_have_attribute('data-state', 'synced', timeout=25000)


def party(p, number, capacity=None, submit=True):
    p.locator('.party-button').click()
    p.locator('#travelers').fill(str(number))
    if capacity is not None:
        p.locator('#party-form select').select_option(str(capacity))
    if submit:
        p.locator('#party-form [type=submit]').click()


def date(p, value):
    p.locator('[data-action=settings-date]').click()
    p.locator('#settings [name=date]').fill(value)
    p.locator('#settings [type=submit]').click()


def trip(p):
    p.locator('[data-action=share]').click()
    code = p.locator('#share-url').input_value().split('#trip=')[1]
    close(p)
    return p.evaluate('async code=>(await import("./planner.js")).decode(code).trip', code)


def exercise(browser):
    marker = uuid4().hex[:10]
    owner = f'owner-{marker}@example.com'
    desktop = device(browser, 1440, url+'#food-five')
    d = desktop.locator
    d('[data-action=save-copy]').click()
    d('[data-action=confirm-copy]').click()
    party(desktop, 5, 4)
    d('#panel [data-action=nights]').click()
    d('[data-night-room="1"]').select_option('2')
    d('.booking-note .basis').first.select_option('unit')
    d('.booking-note [type=number]').first.fill('1300')
    d('.booking-note [type=checkbox]').first.check()
    expect(d('#night-sum')).to_contain_text('2,600')
    expect(d('#night-sum')).to_contain_text('520')
    close(desktop)
    local = trip(desktop)
    assert local['people'] == 5 and local['room'] == 4 and local['days'][1]['room'] == 2
    login(desktop, owner)
    # Sign-in alone never turns an existing local plan into a cloud plan.
    team(desktop, 'list')
    expect(d('#cloud-panel')).to_contain_text('尚無可使用')
    team(desktop, 'home')
    team(desktop, 'create')
    d('#team-name').fill('小組測試 · 海線')
    team(desktop, 'confirm-create')
    synced(desktop)
    assert trip(desktop) == local
    phone = device(second, 390)
    m = phone.locator
    m('.project-nav [data-project=account]').click()
    login(phone, owner, new=False)
    m('[data-project=cloud]').click()
    synced(phone)
    assert trip(phone) == local
    m('#panel [data-action=nights]').click()
    expect(m('.booking-note [type=number]').first).to_have_value('')
    expect(m('.booking-note [type=checkbox]').first).not_to_be_checked()
    expect(m('.night-rooms b').nth(1)).to_contain_text('3 間')
    picture(phone, 'night')
    close(phone)
    party(phone, 7)
    expect(d('.party-button')).to_contain_text('7 人')
    synced(phone)
    reload_device(phone)
    assert trip(phone) == trip(desktop)
    assert phone.evaluate('k=>localStorage.getItem(k)', key) is None
    assert desktop.evaluate('k=>JSON.parse(localStorage.getItem(k))', key) == local
    picture(phone, 'synced')
    print(engine, '同帳號接續、重開、分房同步、私人費用與本機行程分離通過', flush=True)
    d('#cloud-bar').click()
    team(desktop, 'people')
    team(desktop, 'issue')
    link = d('#team-link').input_value()
    assert link.startswith(url+'#join=')
    picture(desktop, 'invite')
    close(desktop)
    friend = device(third, 320, link)
    g = friend.locator
    login(friend, f'guest-{marker}@example.com')
    g('#team-nickname').fill('旅伴小美')
    team(friend, 'join')
    synced(friend)
    assert trip(friend) == trip(desktop)
    assert '#join=' not in friend.url
    g('#cloud-bar').click()
    assert g('[data-team=people]').count() == 0
    picture(friend, 'member')
    close(friend)
    # A settings form remains open on the phone while someone edits the trip.
    party(phone, 6, submit=False)
    date(friend, '2028-02-28')
    expect(d('.date-shortcut')).to_contain_text('2028')
    expect(m('#travelers')).to_have_value('6')
    m('#party-form [type=submit]').click()
    expect(g('.party-button')).to_contain_text('6 人')
    expect(d('.party-button')).to_contain_text('6 人')
    synced(friend)
    synced(phone)
    synced(desktop)
    assert trip(desktop) == trip(phone) == trip(friend)
    assert trip(friend)['date'] == '2028-02-28'
    print(engine, '受邀加入、共同修改、保留另一裝置未送出的編輯通過', flush=True)
    # Conflicting edits to a single field require a human decision.
    party(phone, 4, submit=False)
    party(friend, 8)
    expect(d('.party-button')).to_contain_text('8 人')
    m('#party-form [type=submit]').click()
    expect(m('#cloud-bar')).to_have_attribute('data-state', 'conflict')
    m('#cloud-bar').click()
    team(phone, 'conflict')
    expect(m('.conflict-fields')).to_contain_text('同行人數')
    expect(m('.conflict-fields')).to_contain_text('4 人')
    expect(m('.conflict-fields')).to_contain_text('8 人')
    picture(phone, 'conflict')
    team(phone, 'mine')
    expect(g('.party-button')).to_contain_text('4 人')
    synced(phone)
    m('.save-tools').click()
    expect(m('.version-load').first).to_contain_text('合併前備份')
    close(phone)
    # Device loses network, then reconnects while another field changed.
    phone.context.set_offline(True)
    expect(m('#cloud-bar')).to_have_attribute('data-state', 'offline')
    party(phone, 9)
    date(desktop, '2028-03-04')
    synced(desktop)
    assert trip(desktop)['people'] == 4
    phone.context.set_offline(False)
    expect(d('.party-button')).to_contain_text('9 人', timeout=30000)
    expect(g('.party-button')).to_contain_text('9 人', timeout=30000)
    synced(phone)
    assert trip(desktop) == trip(phone) == trip(friend)
    assert trip(friend)['date'] == '2028-03-04'
    print(engine, '衝突選版、保留備份、斷線重連合併通過', flush=True)
    m('.timing-link [data-action=time]').first.click()
    m('[data-time-day="0"]').click()
    m('[name=minutes-1]').fill('80')
    d('.timing-link [data-action=time]').first.click()
    d('[data-time-day="0"]').click()
    d('[name=minutes-1]').fill('95')
    d('#clock-form [type=submit]').click()
    synced(desktop)
    expect(m('#cloud-bar')).to_have_attribute('data-state', 'incoming', timeout=15000)
    m('#clock-form [type=submit]').click()
    expect(m('#cloud-bar')).to_have_attribute('data-state', 'conflict')
    m('#cloud-bar').click()
    team(phone, 'conflict')
    expect(m('.conflict-fields')).to_contain_text('停留時間')
    expect(m('.conflict-fields')).to_contain_text('1 小時 20 分')
    expect(m('.conflict-fields')).to_contain_text('1 小時 35 分')
    team(phone, 'remote')
    synced(phone)
    assert trip(phone)['days'][0]['times']['p1']['minutes'] == 95
    # Close the offline tab before it can send a draft. On reconnect, a new
    # page in that browser must recover the change against a newer revision.
    phone.context.set_offline(True)
    expect(m('#cloud-bar')).to_have_attribute('data-state', 'offline')
    party(phone, 10, 3)
    assert phone.evaluate("() => Object.keys(localStorage).some(k=>k.startsWith('taiwan-loop.pending.')&&JSON.parse(localStorage[k])?.route)")
    context = phone.context
    replacement = context.new_page()
    phone.close()
    date(desktop, '2028-03-20')
    synced(desktop)
    context.set_offline(False)
    replacement.goto(url)
    replacement.locator('[data-project=cloud]').click()
    phone, m = replacement, replacement.locator
    phone.on('pageerror', lambda e: errors.append(str(e).split('?')[0]))
    pages.append(phone)
    expect(d('.party-button')).to_contain_text('10 人', timeout=30000)
    expect(g('.party-button')).to_contain_text('10 人', timeout=30000)
    synced(phone)
    assert trip(phone)['date'] == '2028-03-20'
    assert trip(desktop) == trip(phone) == trip(friend)
    assert not phone.evaluate("() => Object.keys(localStorage).some(k=>k.startsWith('taiwan-loop.pending.')&&JSON.parse(localStorage[k])?.route)")
    print(engine, '同站停留衝突和實際數值、離線關頁、重開合併通過', flush=True)
    d('#cloud-bar').click()
    team(desktop, 'people')
    expect(d('.member-line').last).to_contain_text('旅伴小美')
    team(desktop, 'remove')
    team(desktop, 'confirm-remove')
    expect(d('[data-team=issue]')).to_be_visible()
    expect(g('#cloud-bar')).to_have_count(0, timeout=28000)
    friend.goto(link)
    team(friend, 'join')
    expect(g('#team-message')).to_contain_text('邀請已失效')
    close(desktop)
    d('#cloud-bar').click()
    team(desktop, 'local')
    expect(d('#cloud-bar')).to_have_count(0)
    assert trip(desktop) == local
    d('.sync-button').click()
    team(desktop, 'list')
    team(desktop, 'pick')
    synced(desktop)
    assert trip(desktop)['people'] == 10
    d('#cloud-bar').click()
    team(desktop, 'logout')
    expect(d('#cloud-bar')).to_have_count(0)
    assert trip(desktop) == local
    assert not errors, errors
    print(engine, '移除成員、舊連結停用、切回本機、雲端清單、登出通過', flush=True)


with sync_playwright() as pw:
    # Independent browser processes emulate different devices.
    browser, second, third = (getattr(pw, engine).launch() for _ in range(3))
    try:
        exercise(browser)
    except Exception:
        for i, page in enumerate(pages):
            if not page.is_closed():
                print(i, page.locator('#cloud-panel').all_inner_texts()[:1] if not page.locator('#team-link').count() else '邀請視窗', errors[:4])
                page.screenshot(path=str(work / f'cloud-{engine}-failure-{i}.png'))
        raise
    finally:
        for client in [browser, second, third]:
            client.close()
