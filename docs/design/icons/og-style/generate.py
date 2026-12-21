from pathlib import Path
import re
import xml.etree.ElementTree as ET

ROOT = Path(__file__).resolve().parents[4]
NS = '{http://www.w3.org/2000/svg}'
OUTPUTS = []


def svg(body, title, muted=False):
    colors = ('#DCE5F0', '#A7B9CF', '#768DA9', '#526986', '#F7F9FE', '#DCE5F0') if muted else ('#FFBE7D', '#FF7910', '#D04A00', '#142E52', '#FFF8ED', '#345C8C')
    top, front, side, ink, paper, blue = colors
    defs = f'<defs><linearGradient id="orange" x2="0.8" y2="1"><stop stop-color="{top}"/><stop offset="1" stop-color="{front}"/></linearGradient><linearGradient id="navy" x2="0.8" y2="1"><stop stop-color="{blue}"/><stop offset="1" stop-color="{ink}"/></linearGradient><linearGradient id="paper" x2="0.7" y2="1"><stop stop-color="#FFFFFF"/><stop offset="1" stop-color="{paper}"/></linearGradient><linearGradient id="edge" x2="0.7" y2="1"><stop stop-color="{front}"/><stop offset="1" stop-color="{side}"/></linearGradient></defs>'
    body = body.replace('INK', ink).replace('PAPER', paper).replace('SIDE', side).replace('FRONT', front)
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 96 96"><title>{title}</title>{defs}<g stroke-linecap="round" stroke-linejoin="round">{body}</g></svg>\n'


def write(name, content):
    path = ROOT / name
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(content)
    OUTPUTS.append(path)


STAR = 'M48 9 59 32 84 36 66 54 70 80 48 68 26 80 30 54 12 36 37 32Z'
BOOK = '<path d="M15 27Q31 21 48 31Q65 21 81 27V75Q64 70 48 80Q32 70 15 75Z" fill="url(#edge)"/><path d="M15 22Q31 16 48 26Q65 16 81 22V68Q64 63 48 73Q32 63 15 68Z" fill="url(#paper)" stroke="INK" stroke-width="2.6"/><path d="M48 27V70M23 34Q33 31 40 35M23 44Q33 41 40 45M56 35Q65 31 73 34M56 45Q65 41 73 44" fill="none" stroke="INK" stroke-width="3"/>'
FLAME = '<path d="M50 8C52 25 72 31 72 53C72 72 61 86 45 86C27 86 17 75 19 60C20 48 26 42 31 35C31 44 36 49 39 50C35 33 44 19 50 8Z" fill="url(#orange)" stroke="SIDE" stroke-width="2.5"/><path d="M47 49C47 58 58 59 58 69C58 77 52 81 45 81C36 81 32 75 33 69C34 61 41 57 47 49Z" fill="url(#paper)"/><path d="M47 24Q44 31 45 36" stroke="PAPER" stroke-width="4" fill="none"/>'
BOLT = '<path d="M55 7 20 53H45L39 89 77 40H51Z" fill="url(#edge)" transform="translate(0 3)"/><path d="M55 4 20 50H45L39 86 77 37H51Z" fill="url(#orange)" stroke="SIDE" stroke-width="2.5"/><path d="M48 22 34 42" stroke="PAPER" stroke-width="4"/>'
CHECK = '<path d="M27 47 41 61 70 32" fill="none" stroke="PAPER" stroke-width="9"/>'
LOCK = '<path d="M34 43V32A14 14 0 0 1 62 32V43" fill="none" stroke="INK" stroke-width="7"/><rect x="25" y="40" width="46" height="36" rx="10" fill="url(#navy)"/><circle cx="48" cy="55" r="4" fill="PAPER"/><path d="M48 58V64" stroke="PAPER" stroke-width="4"/>'
COIN = f'<ellipse cx="48" cy="54" rx="33" ry="34" fill="SIDE"/><circle cx="48" cy="46" r="33" fill="url(#orange)" stroke="SIDE" stroke-width="2.5"/><circle cx="48" cy="46" r="24" fill="url(#paper)" stroke="FRONT" stroke-width="2"/><g transform="translate(23 21) scale(.52)"><path d="{STAR}" fill="url(#orange)"/></g>'
CLIPBOARD = '<rect x="23" y="21" width="54" height="65" rx="12" fill="SIDE"/><rect x="20" y="17" width="54" height="65" rx="12" fill="url(#orange)"/><rect x="27" y="26" width="40" height="48" rx="6" fill="url(#paper)"/><rect x="33" y="11" width="28" height="15" rx="6" fill="url(#navy)"/><path d="m33 41 3 3 6-7m-9 20 3 3 6-7M48 41H59M48 57H59" stroke="INK" stroke-width="3" fill="none"/>'
TROPHY = '<path d="M28 25H14V38Q14 54 32 54M68 25H82V38Q82 54 64 54" stroke="SIDE" stroke-width="7" fill="none"/><path d="M27 16H69V39Q69 59 48 63Q27 59 27 39Z" fill="url(#orange)" stroke="SIDE" stroke-width="2.5"/><path d="M36 23V37" stroke="PAPER" stroke-width="4"/><rect x="42" y="60" width="12" height="14" rx="3" fill="url(#edge)"/><rect x="28" y="72" width="40" height="12" rx="6" fill="url(#navy)"/>'
USER = '<path d="M18 81V72Q18 51 48 51Q78 51 78 72V81Z" fill="SIDE"/><path d="M18 76V68Q18 48 48 48Q78 48 78 68V76Z" fill="url(#orange)"/><circle cx="48" cy="29" r="18" fill="url(#orange)" stroke="SIDE" stroke-width="2"/><path d="M38 23Q39 19 44 18M28 66Q30 58 37 57" stroke="PAPER" stroke-width="4" fill="none"/>'
HOME = '<path d="M24 43H74V81H24Z" fill="SIDE"/><path d="M21 39H71V77H21Z" fill="url(#paper)" stroke="INK" stroke-width="2.5"/><path d="M10 44 46 13 82 44 73 51 46 28 19 51Z" fill="url(#orange)" stroke="SIDE" stroke-width="2.5"/><rect x="39" y="54" width="17" height="23" rx="5" fill="url(#navy)"/><path d="M23 39 46 20" stroke="PAPER" stroke-width="3"/>'
WALLET = '<path d="M17 29 67 18Q76 17 77 27V38H17Z" fill="url(#orange)" stroke="SIDE" stroke-width="2"/><rect x="14" y="30" width="68" height="48" rx="12" fill="url(#navy)"/><rect x="53" y="43" width="31" height="21" rx="8" fill="url(#orange)"/><circle cx="64" cy="53" r="3" fill="PAPER"/><path d="M23 39H43" stroke="PAPER" stroke-width="3"/>'
LEDGER = '<rect x="21" y="16" width="57" height="70" rx="11" fill="SIDE"/><rect x="17" y="11" width="57" height="70" rx="11" fill="url(#orange)"/><rect x="28" y="18" width="39" height="56" rx="5" fill="url(#paper)"/><path d="M23 22V67M36 31H58M36 42H58M36 53H58" stroke="INK" stroke-width="3"/><circle cx="55" cy="63" r="5" fill="FRONT"/>'
CASH = f'<rect x="13" y="23" width="65" height="43" rx="9" fill="SIDE" transform="rotate(-9 48 48)"/><rect x="16" y="30" width="68" height="43" rx="9" fill="url(#paper)" stroke="INK" stroke-width="2.5"/><circle cx="50" cy="51" r="11" fill="url(#orange)"/><path d="M25 46V57M75 46V57" stroke="INK" stroke-width="3"/><g transform="translate(49 49) scale(.47)">{COIN}</g>'
PIG = '<path d="M20 45Q11 41 11 50Q12 59 22 55" fill="none" stroke="SIDE" stroke-width="4"/><path d="M29 64V80H40L43 69M57 68V80H68V62" fill="SIDE"/><ellipse cx="47" cy="48" rx="31" ry="24" fill="url(#orange)"/><path d="M57 27 68 14 72 35" fill="url(#orange)" stroke="SIDE" stroke-width="2.5"/><rect x="69" y="42" width="17" height="19" rx="7" fill="url(#paper)"/><circle cx="66" cy="39" r="3" fill="INK"/><path d="M36 28H48M76 49V54" stroke="INK" stroke-width="3"/><path d="M28 42Q31 36 36 35" stroke="PAPER" stroke-width="4" fill="none"/>'
PHONE = '<rect x="29" y="10" width="42" height="77" rx="12" fill="SIDE"/><rect x="25" y="7" width="42" height="77" rx="12" fill="url(#navy)"/><rect x="31" y="19" width="30" height="50" rx="5" fill="url(#paper)"/><path d="M40 14H51" stroke="PAPER" stroke-width="2"/><circle cx="46" cy="76" r="3" fill="PAPER"/><path d="M37 57V49M46 57V40M55 57V31" stroke="FRONT" stroke-width="5"/>'
NEWS = '<rect x="17" y="22" width="69" height="60" rx="10" fill="SIDE"/><rect x="12" y="17" width="69" height="60" rx="10" fill="url(#paper)" stroke="INK" stroke-width="2.5"/><rect x="22" y="29" width="24" height="22" rx="5" fill="url(#orange)"/><path d="M54 31H70M54 41H70M22 60H70M22 68H56" stroke="INK" stroke-width="3"/>'
CHART = '<rect x="13" y="14" width="70" height="68" rx="13" fill="url(#paper)" stroke="INK" stroke-width="2.5"/><path d="M27 66V52M45 66V42M63 66V31" stroke="FRONT" stroke-width="9"/><path d="m25 38 19-13 12 5 15-14M61 16H71V26" fill="none" stroke="INK" stroke-width="3.5"/>'
PLANT = '<path d="M44 54Q18 51 19 29Q44 27 48 53M49 42Q47 16 73 15Q76 40 49 42" fill="url(#navy)"/><path d="M48 35V67" stroke="INK" stroke-width="4"/><path d="M29 58H68L62 83H35Z" fill="url(#orange)" stroke="SIDE" stroke-width="2.5"/><rect x="25" y="55" width="48" height="10" rx="5" fill="url(#orange)"/>'
SAFE = '<rect x="13" y="16" width="72" height="68" rx="13" fill="SIDE"/><rect x="10" y="11" width="72" height="68" rx="13" fill="url(#navy)"/><rect x="20" y="21" width="52" height="48" rx="7" fill="url(#paper)"/><circle cx="46" cy="45" r="15" fill="url(#orange)" stroke="SIDE" stroke-width="2.5"/><path d="M46 35V55M36 45H56M28 32V39M28 52V59" stroke="INK" stroke-width="3"/>'
CROWN = '<path d="M14 29 33 44 48 17 63 44 82 29 73 72H23Z" fill="url(#orange)" stroke="SIDE" stroke-width="3"/><rect x="22" y="68" width="52" height="13" rx="6" fill="url(#navy)"/><circle cx="48" cy="53" r="6" fill="PAPER"/><circle cx="14" cy="28" r="5" fill="url(#orange)"/><circle cx="48" cy="15" r="5" fill="url(#orange)"/><circle cx="82" cy="28" r="5" fill="url(#orange)"/>'
PENCIL = '<g transform="rotate(42 48 48)"><rect x="36" y="15" width="24" height="57" rx="5" fill="url(#orange)" stroke="SIDE" stroke-width="2.5"/><path d="M36 70 48 88 60 70Z" fill="url(#paper)" stroke="INK" stroke-width="2"/><path d="m44 82 4 6 4-6" fill="INK"/><rect x="36" y="7" width="24" height="16" rx="6" fill="url(#navy)"/><path d="M42 28V61" stroke="PAPER" stroke-width="3"/></g>'
SCREEN = f'<rect x="10" y="19" width="72" height="55" rx="12" fill="url(#navy)"/><rect x="17" y="26" width="58" height="38" rx="7" fill="url(#paper)"/><path d="m39 33 19 12-19 12Z" fill="FRONT"/><path d="M34 82H59M46 74V82" stroke="INK" stroke-width="5"/><g transform="translate(50 43) scale(.5)">{BOLT}</g>'
TERMS = f'<g transform="translate(-1 0) scale(.88)">{BOOK}</g><circle cx="66" cy="62" r="16" fill="url(#paper)" stroke="INK" stroke-width="4"/><path d="m77 75 11 12" stroke="INK" stroke-width="7"/><path d="M60 56Q63 53 67 54" stroke="FRONT" stroke-width="3" fill="none"/>'

stats = {'terms': TERMS, 'streak': FLAME, 'xp': f'<path d="{STAR}" fill="url(#orange)" stroke="SIDE" stroke-width="2.5"/><path d="m41 28-5 12-10 2" fill="none" stroke="PAPER" stroke-width="3"/>', 'energy': BOLT, 'energy-ad': SCREEN, 'edit': PENCIL, 'point': COIN}
for name, body in stats.items():
    write(f'public/icons/stat/icon-{name}.svg', svg(body, name))

for name, body in {'home': HOME, 'quest': CLIPBOARD, 'league': TROPHY, 'my': USER}.items():
    for inactive in (False, True):
        write(f'public/icons/nav/{name}{"-inactive" if inactive else ""}.svg', svg(body, name, inactive))

node_symbols = {'current': BOOK, 'done': CHECK, 'review': f'<g transform="translate(-7 0) scale(.8)">{LEDGER}</g><path d="M59 42A17 17 0 1 1 51 67M48 54 49 69 64 66" stroke="INK" stroke-width="4" fill="none"/>', 'locked': LOCK}
for state, symbol in node_symbols.items():
    face = 'url(#paper)' if state == 'locked' else 'url(#orange)'
    body = f'<circle cx="48" cy="54" r="38" fill="SIDE"/><circle cx="48" cy="46" r="38" fill="{face}" stroke="SIDE" stroke-width="2"/><path d="M22 30Q28 16 44 15" fill="none" stroke="PAPER" stroke-width="3"/><g transform="translate(16 13) scale(.66)">{symbol}</g>'
    write(f'public/path/node-{state}.svg', svg(body, state, state == 'locked'))

league = {'01-empty': WALLET, '02-ledger': LEDGER, '03-saver': CASH, '04-savings': PIG, '05-routine': PHONE, '06-news': NEWS, '07-investor': CHART, '08-holder': PLANT, '09-rich': SAFE, '10-master': CROWN}
for name, body in league.items():
    for locked in (False, True):
        write(f'public/league/icons/league-icon-{name}{"-locked" if locked else ""}.svg', svg(body, name, locked))

for family, levels in [('word', [1, 10, 50, 100, 200, 500, 1000]), ('streak', [3, 7, 14, 30, 60, 100]), ('xp', [100, 500, 1000, 2000, 5000, 10000])]:
    symbol = BOOK if family == 'word' else FLAME if family == 'streak' else stats['xp']
    for tier, need in enumerate(levels):
        for variant in ('', '-small', '-locked'):
            ribbon = '<path d="m24 57-6 31 17-7 10 10 5-28M72 57l6 31-17-7-10 10-5-28" fill="url(#navy)"/>' if tier > 0 else ''
            body = ribbon + '<circle cx="48" cy="45" r="34" fill="SIDE"/><circle cx="48" cy="41" r="34" fill="url(#orange)" stroke="SIDE" stroke-width="2.5"/><circle cx="48" cy="41" r="27" fill="url(#paper)"/>'
            body += f'<g transform="translate(25 17) scale(.48)">{symbol}</g>'
            for i in range(tier + 1):
                x = 48 + (i - tier / 2) * 6
                body += f'<circle cx="{x:g}" cy="70" r="1.8" fill="INK"/>'
            if tier >= 3 and variant != '-small':
                body += '<path d="m11 14 2-6 2 6 6 2-6 2-2 6-2-6-6-2ZM79 22l2-5 2 5 5 2-5 2-2 5-2-5-5-2Z" fill="FRONT"/>'
            write(f'public/badges/v3/badge-{family}{need}{variant}.svg', svg(body, f'{family} {need}', variant == '-locked'))

for number in range(1, 5):
    old = ET.parse(ROOT / f'public/icons/num/num-{number}.svg').getroot()
    digit = old.find(f'{NS}path').attrib['d']
    for selected in (False, True):
        background, foreground = ('#D04A00', '#FFFFFF') if selected else ('#EDF2FB', '#142E52')
        body = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><title>{number}번</title><circle cx="16" cy="17" r="14" fill="{background}"/><circle cx="16" cy="15.5" r="13.2" fill="{background}" stroke="{foreground}" stroke-opacity=".14"/><path d="{digit}" fill="{foreground}"/></svg>\n'
        write(f'public/icons/num/num-{number}{"-selected" if selected else ""}.svg', body)

write('public/icons/week/week-done-star.svg', svg(f'<path d="{STAR}" fill="url(#paper)" stroke="#FFBE7D" stroke-width="3"/>', '출석 완료'))

assert len(OUTPUTS) == 105
for path in OUTPUTS:
    content = path.read_text()
    tree = ET.fromstring(content)
    ids = {node.attrib['id'] for node in tree.iter() if 'id' in node.attrib}
    assert set(re.findall(r'url\(#([^)]*)\)', content)) <= ids, path
    assert not re.search(r'<(?:script|foreignObject|image|text|filter)\b', content), path
    assert not any(color in content.upper() for color in ['#8C7C6D', '#F8EFDE', '#1F1A17']), path
print(f'Generated and validated {len(OUTPUTS)} OG-style SVG icons.')
