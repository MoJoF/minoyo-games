#!/usr/bin/env python3
"""Independent offline Capture export. No modification to the source game."""
from pathlib import Path
import argparse, re, shutil, zipfile, subprocess
from radio import apply as neutral_radio
HERE=Path(__file__).resolve().parent
GAME=HERE.parent
ROOT=GAME.parent.parent

parser=argparse.ArgumentParser()
parser.add_argument('--english', type=Path, help='Directory containing translated texts.js, index.html, card-text.js and optionally overrides/')
parser.add_argument('--out', type=Path)
parser.add_argument('--translations', type=Path, nargs='*', default=[])
parser.add_argument('--check', action='store_true', help='unobfuscated test package')
parser.add_argument('--modules', action='store_true', help='debug only: native modules, no translation bundle')
parser.add_argument('--allow-incomplete', action='store_true', help='development preview, not a release')
args=parser.parse_args()
out=(args.out or HERE/('dist-check' if args.check or args.modules or args.allow_incomplete else 'dist')).resolve()
if out.parent != HERE or out.name not in ('dist','dist-check'):
    raise ValueError('Use dist or dist-check inside this export directory')
if (args.check or args.modules or args.allow_incomplete) and out.name!='dist-check':
    raise ValueError('Development builds must use dist-check')
if out.exists(): shutil.rmtree(out)
folder=out/'games/capture'
folder.mkdir(parents=True)
(folder/'js').mkdir()
def replace(s,a,b):
    if a not in s: raise ValueError(f'Patch no longer applies: {a[:100]}')
    return s.replace(a,b)
def regex(s,a,b):
    s,n=re.subn(a,lambda m:b,s,flags=re.M|re.S)
    if not n: raise ValueError(f'Patch no longer applies: {a[:100]}')
    return s
def between(s,a,b,new=''):
    start=s.index(a); end=s.index(b,start); return s[:start]+new+s[end:]
def function(s,name,body):
    return regex(s,r'^(?:export )?function '+name+r'\([^\n]*?\) \{.*?^\}',body)
def read(path):return path.read_text(encoding='utf-8')
def write(path,s):path.write_text(s,encoding='utf-8')
# Main: no connections, lobby sessions, invitations, or guest simulation.
def main(s):
    s=regex(s,r'^import [^\n]*? from "\./(?:net|netplay|pwa)\.js";\n','')
    s=replace(s,'onFullscreenChange, toggleFullscreen, updateUiScale','updateUiScale')
    s=replace(s,'applyRoomSettings, joinRoomFromMenu, onLoadoutChange, ','')
    s=between(s,'// --- Сетевая комната ---','function togglePause()')
    s=between(s,'  if (inNetMatch()) {','  if (game.phase === "running") {')
    s=regex(s,r'^  if \(net\.isHost\(\) && net\.net\.room.*?\n','')
    s=replace(s,'  netplay.stopSession();\n','')
    s=between(s,'dom.primaryButton.addEventListener','dom.retryButton.addEventListener','''dom.primaryButton.addEventListener("click", () => {
  initAudio(); playSound("click");
  const kind = overlayState();
  if (closePanel()) return;
  if (kind === "pause") togglePause();
  else if (kind === "menu" && menuPageName() === "settings") openMenuPage("home");
  else if (kind === "mission-result") {
    const info = missionResultInfo();
    if (!info.success && info.scene != null) armCheckpoint();
    if (info.success && !info.nextId) leaveMatch();
    else playMission(info.success ? info.nextId : game.mission.def.id);
  } else if (kind === "finale") leaveMatch();
  else newMatch();
});
''')
    s=replace(s,'  if (net.isHost()) hostStart(game.mission.def.id);\n  else if (!net.inRoom()) playMission(game.mission.def.id);','  playMission(game.mission.def.id);')
    s=between(s,'  const kind = overlayState();\n  if (kind === "pause" && inNetMatch())','});\ndom.pauseButton','  leaveMatch();\n')
    s=replace(s,'  onFullscreen: toggleFullscreen,\n','')
    s=between(s,'bindPwa();','let padAnnounced')
    s=replace(s,'    if (window.parent === window) document.querySelector(".back-link").click();','    // No external navigation in the standalone game.')
    s=replace(s,'netplay.onGuestLoadout(() => refreshMenu());\n','')
    s=replace(s,'  sendHelloIfNeeded(true);\n','')
    s=replace(s,' && !inNetMatch()','')
    s=function(s,'matchControls','function matchControls() { return readControls(); }')
    s=regex(s,r'  if \(netplay\.isNetGuest\(\)\) \{.*?\} else if \(game.phase === "running"\) \{','  if (game.phase === "running") {')
    s=replace(s,'  if (netplay.isNetHost()) netplay.hostTick(dt);\n','')
    s=replace(s,'netplay.withOwnSmoothing(() => updateTankVisuals(dt));','updateTankVisuals(dt);')
    s=replace(s,'netplay.withOwnSmoothing(draw);','draw();')
    s=s[:s.index('// Полигон пушек: ?debug=weapons')]
    return s
def ui(s):
    s=regex(s,r'^import [^\n]*? from "\./(?:net|netplay|screen)\.js";\n','')
    s=between(s,'  // Во весь экран (screen.js).','  // Вертикальная синхронизация')
    s=between(s,'  let renameTimer = 0;','  for (const tab of dom.menuTabs)')
    s=between(s,'export function createRoomFromMenu()','function myRoomPlayer()','function syncLobby() {}\n')
    s=function(s,'myRoomPlayer','function myRoomPlayer() { return null; }')
    s=function(s,'renderFriendsStart','''function renderFriendsStart() {
  const cards = [];
  if (navigator.getGamepads && !(coarsePointer.matches && !connectedPads().length && !couch.players.length)) {
    cards.push(choiceCard("local", "gamepad", TEXT.ui["friends.local"], couch.players.length ? couchCount() : TEXT.ui["friends.local.note"], () => {
      localLobby = true; menuChanged(); focusPageStart();
    }));
  }
  dom.friendsChoices.replaceChildren(...cards);
}''')
    s=between(s,'function renderNetRoom(room) {','// --- Игроки у этого экрана:')
    s=regex(s,r'^  renderNetRoom\(room\);\n  dom\.squadSlots\.hidden = !room;\n  dom\.squadSlots\.classList\.toggle[^\n]*\n  if \(room\) dom\.squadSlots\.replaceChildren[^\n]*\n','')
    s=regex(s,r'^  (?:friendsError|netRoom|squadSlots): [^\n]*\n','')
    for a,b in [('net.inRoom()','false'),('net.isGuest()','false'),('net.isHost()','false'),('net.net.room','null')]:
        s=s.replace(a,b)
    s=re.sub(r'guestLocals\([^)]*\)','0',s)
    # strip the player-name network listener above and only local names remain.
    s=regex(s,r'  let story = null;\n  if \(mission.story\) \{.*?\n  \}\n','')
    s=replace(s,'    story);','    null);')
    s=regex(s,r'    const lore = relic\.found.*?\n    \}\n','')
    s=replace(s,'info.finale ? TEXT.ui["showMissionResult.5"] : TEXT.ui["showMissionResult.6"]','TEXT.ui["showMissionResult.6"]')
    s=function(s,'showFinale','export function showFinale() { showMenu(); }')
    s=replace(s,'const FINALE_CREDITS = TEXT.ui.FINALE_CREDITS;','')
    s=replace(s,'  if (SPEAKERS[who]) return { who, text, speaker: SPEAKERS[who] };','')
    s=replace(s,'MISSIONS, SPEAKERS, UPCOMING_WORLDS, WORLDS','MISSIONS, UPCOMING_WORLDS, WORLDS')
    s=replace(s,'TEXT.ui["updateHomeNotes.2"]','TEXT.ui["friends.local.note"]')
    s=replace(s,'      home && hint(["BACK"], names.exit)','      false')
    return s
def html(s):
    s=re.sub(r'^.*<script src="/splash/splash.js".*\n','',s,flags=re.M)
    s=regex(s,r'    <header class="topbar">.*?</header>','')
    s=regex(s,r'^[^\n]*id="(?:fullscreenToggle|fullscreenButton)"[^\n]*\n','')
    s=regex(s,r'\s*<label[^>]*id="fullscreenRow".*?</label>','')
    s=regex(s,r'^[^\n]*<kbd>F</kbd> весь экран[^\n]*\n','')
    s=s.replace('href="/','href="./').replace('src="/','src="./')
    s=s.replace('По сети или на одном экране','На одном экране')
    s=regex(s,r'^[^\n]*id="(?:friendsError|netRoom|squadSlots)"[^\n]*\n','')
    return s
# Source is copied as native modules. All import paths remain valid in the archive.
for name in ['css','icons']:
    shutil.copytree(GAME/name,folder/name)
menu_css=folder/'css/menu.css'
write(menu_css,replace(read(menu_css),'font-size: 10px;','font-size: 11px;'))
style_css=folder/'css/style.css'
write(style_css,read(style_css).replace('font-size: 8px;','font-size: 11px;').replace('font-size: 10px;','font-size: 11px;'))
for p in (ROOT/'card').iterdir():
    if p.is_file() and p.suffix in ('.js','.css'):
        (out/'card').mkdir(exist_ok=True)
        shutil.copy(p,out/'card'/p.name)
for p in (GAME/'js').glob('*.js'):
    if p.stem in {'net','netplay','hot-packet','pwa'}:continue
    s=read(p)
    if args.english:
        override=args.english/'overrides'/p.name
        if override.is_file():s=read(override)
        if p.name=='texts.js':s=read(args.english/'texts.js')
    if p.name=='main.js':s=main(s)
    if p.name=='ui.js':s=ui(s)
    if p.name in ('ui.js','modes.js'):
        s=regex(s,r'^const plural = \(count, one, few, many\) => \{.*?^\};',
                'const plural = (count, one, few, many) => {\n  const form = new Intl.PluralRules(document.documentElement.lang || "ru").select(count);\n  return form === "one" ? one : form === "few" ? few : many;\n};')
    if p.name=='tutorial.js':s=replace(s,'import { isGuest } from "./net.js";','const isGuest = () => false;')
    if p.name=='screen.js':s=s[:s.index('export function isFullscreen()')]+'window.addEventListener("resize", updateUiScale);\nupdateUiScale();\n'
    if p.name=='input.js':s=regex(s,r'    \} else if \(\(key === "f"[^\n]*\n      handlers\.onFullscreen\(\);\n','')
    if p.name=='missions.js':s=regex(s,r'^  story: \[[^\n]*\],\n|^  story: \[\n.*?^  \],\n','')
    if p.name=='missions.js':
        s=regex(s,r'^const avatar = .*?^export const SPEAKERS = \{.*?^\};\n','export const SPEAKERS = {};\n')
    if p.name=='texts.js':
        s=neutral_radio(s)
        s=replace(s,'count % 10 === 1 && count % 100 !== 11 ? "машина" : count % 10 >= 2 && count % 10 <= 4 && (count % 100 < 12 || count % 100 > 14) ? "машины" : "машин"','new Intl.PluralRules(document.documentElement.lang || "ru").select(count) === "one" ? "машина" : new Intl.PluralRules(document.documentElement.lang || "ru").select(count) === "few" ? "машины" : "машин"')
        s=regex(s,r'^  (?:net|netplay|pwa|roles): \{.*?^  \},\n','')
        s=regex(s,r'^    FINALE_CREDITS: \[.*?^    \],\n','')
        s=between(s,'    "showFinale.1":','    "showPause.1":')
        s=regex(s,r'^    "(?:LEFT_TEXT\.[^"]+|renderNetRoom\.[^"]+|renderSquad\.[^"]+|renderTeamPicker\.[^"]+|updatePrimary\.[^"]+|fullscreen\.[^"]+|friends\.(?:create|join(?:\.note)?)|lobby\.(?:players|hostChose|notReady|locals)|updateHomeNotes\.2|showPause\.(?:1|2|4|5)|showMissionResult\.9|renderCampaign\.1)": [^\n]*\n','')
        s=re.sub(r'^\s*"(?:story\[\d+\]|relic\.lore)"\s*:.*?,$','',s,flags=re.M)
    if p.name=='campaign.js':
        s=replace(s,'announce(entry.from ? entry.from + ": " + text : text, undefined, Boolean(entry.urgent));','if (text) announce(text, undefined, Boolean(entry.urgent));')
    if p.name=='card.js':
        s=replace(s,'cover: "/games/capture/icons/cover.webp"','cover: "./games/capture/icons/cover.webp"')
    write(folder/'js'/p.name,s)
if args.english:write(out/'card/text.js',read(args.english/'card-text.js'))
write(out/'index.html',html(read(args.english/'index.html' if args.english else GAME/'index.html')))
if not args.modules:
    subprocess.run(['python3',str(HERE/'extract.py')],check=True)
    packs=sorted((HERE/'locales').glob('*.json'))+args.translations
    subprocess.run(['node',str(HERE/'bundle.mjs'),str(out),*[str(p.resolve()) for p in packs],*(['--check'] if args.check else []),*(['--allow-incomplete'] if args.allow_incomplete or args.check else [])],check=True)
archive=out.parent/(out.name+'.zip')
size=sum(p.stat().st_size for p in out.rglob('*') if p.is_file())
if size>50_000_000:raise ValueError('Basic Launch without SDK exceeds 50 MB')
if len(list(out.rglob('*')))>1500:raise ValueError('File count exceeds 1500')
with zipfile.ZipFile(archive,'w',zipfile.ZIP_DEFLATED,compresslevel=9) as z:
    for p in sorted(out.rglob('*')):
        if p.is_file():z.write(p,p.relative_to(out))
print(f'{out}: {sum(p.stat().st_size for p in out.rglob("*") if p.is_file()):,} bytes; {archive}: {archive.stat().st_size:,} bytes')
