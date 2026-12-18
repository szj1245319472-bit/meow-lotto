from pathlib import Path
import base64,html,json,re,math,shutil,subprocess,xml.etree.ElementTree as ET
p=Path(__file__).resolve().parent.parent
base_copy=p/"design"/"base"/"index.html"
baseline=base_copy.read_text() if base_copy.is_file() else subprocess.check_output(
 ["git","show","c722fc06eeb85665bbdc0d328b1a80f0fd5f25c7:dist/index.html"],cwd=p,text=True)
s=baseline
locales=json.loads((p/"design/stage-locales.json").read_text())
formal=p/"design"/"phase4"
for lng,extra in json.loads((formal/"formal-locales.json").read_text()).items():
 locales[lng].update(extra)
phase4_bundle=subprocess.check_output(["node",str(formal/"bundle.cjs")],cwd=p,text=True)
m=re.search(r'data:image/webp;base64,[A-Za-z0-9+/=]+',s);assert m
old=m[0]
def polygon(points,fill,stroke=None,sw=0):
 return f'<polygon points="{points}" fill="{fill}"'+(f' stroke="{stroke}" stroke-width="{sw}"' if stroke else '')+'/>'
def ring(cx,cy,rx,ry):
 return ' '.join(f'{cx+rx*math.cos((i+.5)*math.tau/8):.1f},{cy+ry*math.sin((i+.5)*math.tau/8):.1f}' for i in range(8))
fx=['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 2112 1188">']
fx.append(f'''<defs><image id="cast" width="2112" height="1188" href="{old}"/>
<clipPath id="left"><path d="M365 586 L365 486 Q382 422 440 395 Q503 362 565 394 L590 401 Q655 432 682 502 L738 527 L742 565 L731 621 L702 644 L654 659 L606 678 L478 679 L423 658 L386 635 Z"/></clipPath>
<clipPath id="right"><path d="M1353 554 Q1377 441 1458 403 Q1523 369 1581 391 Q1659 382 1715 445 Q1745 481 1753 573 L1743 625 L1722 643 L1670 653 L1623 680 L1502 680 L1434 647 L1381 632 Z"/></clipPath></defs>''')
fx.append('<rect width="2112" height="1188" fill="#30283f"/>')
for pts,col in [
 ('0,0 2112,0 1760,770 350,770','#172333'),('245,170 670,0 1455,0 1870,170 1680,730 432,730','#203345'),
 ('650,20 1470,0 1720,464 1350,741 694,741 463,438','#294054'),('650,20 1060,0 1010,740 688,740 460,440','#223748'),
 ('0,0 250,0 340,792 0,979','#292d39'),('1860,0 2112,0 2112,979 1772,792','#332e38'),
 ('0,886 351,724 1762,724 2112,886 2112,1188 0,1188','#19222e'),
 ('136,870 426,752 1688,752 1976,870 1976,939 1694,1021 418,1021 136,939','#a592ae'),
 ('136,866 426,752 1688,752 1976,866 1694,953 418,953','#c7afbe'),
 ('136,866 418,953 1694,953 1976,866 1976,883 1694,972 418,972 136,883','#e1c2ca')]:
 fx.append(polygon(pts,col))
for j in [0,1]:
 side=['','translate(2112,0) scale(-1,1)'][j];fx.append(f'<g transform="{side}">')
 fx.append(polygon('260,355 299,349 368,785 328,799','#496072'))
 fx.append(polygon('308,643 395,619 419,787 331,809','#334658'))
 fx.append(polygon('252,760 345,743 387,762 387,844 278,867 242,839','#253447'))
 fx.append(polygon('253,766 345,750 368,765 277,789','#566a78'))
 fx.append('</g>')
fx.append("""<defs>
<radialGradient id="studio"><stop stop-color="#40577c"/><stop offset="1" stop-color="#132039"/></radialGradient>
<linearGradient id="showcurtain"><stop stop-color="#30132d"/><stop offset=".51" stop-color="#7f304a"/><stop offset="1" stop-color="#37152f"/></linearGradient></defs>
<path d="M0 10Q1056 240 2112 10V775Q1056 841 0 775Z" fill="#1c2450"/>
<path d="M166 144Q1056 320 1946 144V708Q1056 774 166 708Z" fill="#273e86"/>
<path d="M243 475Q582 148 1035 396T1853 405" fill="none" stroke="#e6a49e" stroke-width="13" opacity=".54"/>
<path d="M244 501Q583 174 1036 422T1853 431" fill="none" stroke="#eacbbb" stroke-width="6" opacity=".78"/>
<path d="M110 98L217 143V715L110 705Z M2002 98L1895 143V715L2002 705Z" fill="url(#showcurtain)"/>
<path d="M0 100Q1056 347 2112 100 M0 715Q1056 800 2112 715" fill="none" stroke="#c18a65" stroke-width="17"/>
<path d="M0 81Q1056 328 2112 81 M0 693Q1056 778 2112 693" fill="none" stroke="#ffcc8d" stroke-dasharray="1 86" stroke-linecap="round" stroke-width="19"/>
<path d="M0 783Q1056 894 2112 783V1188H0Z" fill="#282742"/>
<path d="M92 793L0 994V1188H155L587 817ZM734 835L544 1188H790L981 856ZM1115 857L1322 1188H1600L1373 849ZM1541 833L1996 1188H2112V1067L1778 811Z" fill="#52405c" opacity=".74"/>
<circle cx="592" cy="340" r="43" fill="#be7185"/><circle cx="572" cy="327" r="24" fill="#df9e9a"/>
<path d="M1360 351l7 23 24 7-24 7-7 23-7-23-24-7 24-7z M431 268l7 20 20 7-20 7-7 21-7-21-20-7 20-7z" fill="#ffe0b8"/>
<g transform="translate(1670 371) rotate(-20)"><rect x="-57" y="-29" width="114" height="58" fill="#f3cfa0"/><rect x="-44" y="-18" width="88" height="36" fill="none" stroke="#8d5878" stroke-width="5"/><path d="M0-13l5 9 10 4-10 4-5 9-5-9-10-4 10-4z" fill="#8d5878"/></g>
""")
fx.append("""<defs>
<linearGradient id="spot-cone" x2="0" y2="100%"><stop stop-color="#fff0db" stop-opacity=".37"/><stop offset=".76" stop-color="#ffe0c5" stop-opacity=".15"/><stop offset="1" stop-color="#ffe0bd" stop-opacity="0"/></linearGradient>
<radialGradient id="spot-foot"><stop stop-color="#fff3dc" stop-opacity=".43"/><stop offset="1" stop-color="#ffe0c5" stop-opacity="0"/></radialGradient>
<filter id="spot-feather"><feGaussianBlur stdDeviation="13"/></filter>
</defs>
<g id="static-spotlights">
<path d="M309 227L366 235 711 934 419 935Z M1803 227L1746 235 1401 934 1693 935Z" fill="url(#spot-cone)" filter="url(#spot-feather)"/>
<ellipse cx="565" cy="941" rx="172" ry="64" fill="url(#spot-foot)"/>
<ellipse cx="1547" cy="941" rx="172" ry="64" fill="url(#spot-foot)"/>
<path d="M323 170V203M1789 170V203" fill="none" stroke="#171a2d" stroke-width="13"/>
<path d="M291 197l46-19 40 48-62 24z M1821 197l-46-19-40 48 62 24z" fill="#272439" stroke="#595167" stroke-width="4"/>
<path d="M316 235l48-18 6 8-50 19z M1796 235l-48-18-6 8 50 19z" fill="#fff4dc"/>
<path d="M612 227l57 8 233 699H662Z M1500 227l-57 8-233 699h240Z" fill="url(#spot-cone)" filter="url(#spot-feather)" opacity=".74"/>
<ellipse cx="782" cy="941" rx="118" ry="48" fill="url(#spot-foot)"/>
<ellipse cx="1330" cy="941" rx="118" ry="48" fill="url(#spot-foot)"/>
<path d="M625 170V203M1487 170V203" fill="none" stroke="#171a2d" stroke-width="13"/>
<path d="M593 197l46-19 40 48-62 24z M1519 197l-46-19-40 48 62 24z" fill="#272439" stroke="#595167" stroke-width="4"/>
<path d="M618 235l48-18 6 8-50 19z M1494 235l-48-18-6 8 50 19z" fill="#fff4dc"/>
<path d="M1031 228h50l80 717H951Z" fill="url(#spot-cone)" filter="url(#spot-feather)" opacity=".78"/>
<ellipse cx="1056" cy="945" rx="114" ry="49" fill="url(#spot-foot)" opacity=".78"/>
<path d="M1056 168v28" fill="none" stroke="#171a2d" stroke-width="13"/>
<path d="M1028 193h56l12 34-13 14h-54l-13-14z" fill="#272439" stroke="#595167" stroke-width="4"/>
<path d="M1031 229h50l-5 10h-40z" fill="#fff4dc"/>
</g>""")
fx.append('<g id="draw-machine" transform="translate(158.4 134.1) scale(.85)">')
for pts,col in [
 ('759,817 843,763 1269,763 1353,817 1321,894 793,894','#31384a'),
 ('810,792 881,749 1231,749 1302,792 1283,853 829,853','#67515c'),
 ('888,757 913,714 1200,714 1224,757 1192,790 920,790','#70818b')]:
 fx.append(polygon(pts,col))
fx.append('<circle cx="1056" cy="575" r="235" fill="#293b51" stroke="#7b929d" stroke-width="12"/>')
for i in range(24):
 a=i*math.tau/24;b=(i+1)*math.tau/24
 def pt(r,t): return f'{1056+r*math.cos(t):.1f},{575+r*math.sin(t):.1f}'
 fx.append(polygon(' '.join([pt(224,a),pt(224,b),pt(195,b),pt(195,a)]),['#384f65','#40586d','#3b5369'][i%3]))
fx.append('<path d="M987 359Q1056 335 1125 359" stroke="#f4d8b1" stroke-width="11" stroke-linecap="round" opacity=".58" fill="none"/>')
for j,(x,y,n) in enumerate([(930,646,9),(1008,680,5),(1110,676,12),(1173,634,23),(916,578,2),(1000,596,16),(1084,608,7),(1167,565,20),(956,521,4),(1044,518,26),(1111,546,18)]):
 fx.append(f'<polygon points="{ring(x,y,42,40)}" fill="{["#ac875e","#b17460","#788ba1","#789981","#9d8393"][j%5]}"/>')
 fx.append(f'<circle cx="{x}" cy="{y}" r="18" fill="#e7dac1"/><text x="{x}" y="{y+6}" font-size="18" font-weight="700" font-family="monospace" text-anchor="middle" fill="#273041">{n}</text>')
fx.append('</g>')
fx.append("""<defs>
<pattern id="brick" width="120" height="58" patternUnits="userSpaceOnUse">
<rect width="120" height="58" fill="#795752"/><path d="M0 1h120 M0 29h120 M58 2v27 M0 31v26 M118 30v28" stroke="#443c43" stroke-width="4"/>
<path d="M4 7h49 M66 5h48 M5 35h109" stroke="#9a7060" stroke-width="2" opacity=".42"/>
</pattern>
<radialGradient id="warm"><stop stop-color="#f5ba8b" stop-opacity=".45"/><stop offset="1" stop-color="#ed9568" stop-opacity="0"/></radialGradient>
<radialGradient id="cool"><stop stop-color="#6bc8e9" stop-opacity=".4"/><stop offset="1" stop-color="#69b1d0" stop-opacity="0"/></radialGradient></defs>
<ellipse cx="1056" cy="329" rx="590" ry="300" fill="url(#cool)"/>
<ellipse cx="550" cy="887" rx="455" ry="144" fill="url(#warm)"/>
<ellipse cx="1570" cy="887" rx="455" ry="144" fill="url(#warm)"/>
<defs>
<radialGradient id="dark-coat" cx=".56" cy=".20" r=".85"><stop stop-color="#51464b"/><stop offset=".59" stop-color="#382f37"/><stop offset="1" stop-color="#261f2b"/></radialGradient>
<radialGradient id="tabby-coat" cx=".46" cy=".33" r=".82"><stop stop-color="#e4ac6d"/><stop offset=".58" stop-color="#bb7548"/><stop offset="1" stop-color="#8b4e37"/></radialGradient>
<radialGradient id="cream-fur" cx=".53" cy=".16" r=".9"><stop stop-color="#e3ccaf"/><stop offset=".70" stop-color="#c8b197"/><stop offset="1" stop-color="#a98b7b"/></radialGradient>
<radialGradient id="tabby-belly" cx=".46" cy=".43" r=".63"><stop stop-color="#e8b77f"/><stop offset=".78" stop-color="#d0935d"/><stop offset="1" stop-color="#c58453"/></radialGradient>
<clipPath id="tabby-flanks"><path d="M1524 671Q1538 651 1577 653Q1610 649 1625 667Q1656 694 1670 746Q1684 781 1660 821Q1643 847 1606 852L1545 850Q1505 841 1489 813Q1461 779 1483 735Q1495 690 1524 671Z"/></clipPath>
</defs>
<g transform="translate(0 245.56) scale(1 .72)">
<!-- Static fallback: naturally furred bodies, with the original portrait/head art above them. -->
<path d="M497 789Q453 815 418 817L385 807Q356 798 350 768Q343 744 359 726Q372 713 391 716Q408 720 408 733Q405 744 394 753Q381 764 391 776Q410 793 442 777L483 756Z" fill="url(#dark-coat)"/>
<path d="M1625 782Q1660 801 1702 804Q1736 802 1745 785Q1757 766 1743 750Q1732 739 1735 724Q1744 712 1759 719Q1788 732 1788 762Q1784 797 1754 815Q1716 836 1662 816L1615 802Z" fill="url(#tabby-coat)"/>
<path d="M1739 746Q1753 741 1774 734M1750 763Q1768 767 1785 761M1746 785Q1759 790 1773 794" fill="none" stroke="#985833" stroke-width="8" opacity=".6"/>
<path d="M480 809Q487 795 521 797Q541 805 545 829L544 851Q537 866 507 869Q478 870 470 860Q461 850 469 833Z M571 817Q583 795 613 802Q640 808 646 835L645 853Q639 868 607 870Q578 870 569 859Q561 848 571 817Z" fill="url(#cream-fur)"/>
<path d="M1498 811Q1509 796 1537 801Q1561 804 1564 830L1561 853Q1556 870 1523 870Q1494 870 1488 857Q1483 847 1498 811Z M1584 822Q1591 800 1620 799Q1646 804 1652 831L1651 855Q1643 870 1614 870Q1587 870 1578 857Q1571 848 1584 822Z" fill="url(#tabby-coat)"/>
<path d="M490 680Q505 653 544 653L578 652Q613 654 635 682Q658 720 664 760Q676 797 654 821Q634 848 593 854Q546 857 507 846Q470 835 458 811Q440 779 459 731Q470 698 490 680Z" fill="url(#dark-coat)"/>
<path d="M520 663Q546 654 571 654L602 665Q608 689 599 709Q603 728 595 746Q591 768 568 775Q552 782 529 772Q510 758 509 739Q485 717 500 689Z" fill="url(#cream-fur)"/>
<path d="M490 698Q472 683 445 699Q424 710 411 699Q405 693 404 677Q406 652 394 645Q380 633 369 647Q353 661 361 697Q367 725 393 740Q423 752 451 738Q476 732 499 713Z" fill="url(#dark-coat)"/>
<path d="M362 696Q359 688 360 671Q360 651 371 641Q387 630 398 648Q409 664 404 680L401 692Q387 705 362 696Z" fill="url(#cream-fur)"/>
<path d="M627 695Q650 697 662 713Q665 728 673 730Q686 739 687 752Q682 772 660 774Q640 769 629 753Q614 736 611 710Z" fill="url(#dark-coat)"/>
<path d="M1524 671Q1538 651 1577 653Q1610 649 1625 667Q1656 694 1670 746Q1684 781 1660 821Q1643 847 1606 852L1545 850Q1505 841 1489 813Q1461 779 1483 735Q1495 690 1524 671Z" fill="url(#tabby-coat)"/>
<path d="M1541 669Q1568 661 1596 668Q1630 683 1636 726Q1643 768 1617 801Q1591 827 1550 813Q1509 804 1507 763Q1508 706 1541 669Z" fill="url(#tabby-belly)"/>
<path d="M1474 720Q1505 724 1525 742M1476 754Q1496 756 1512 773M1667 706Q1640 717 1627 735M1680 740Q1654 745 1638 762M1682 777Q1662 779 1647 795" fill="none" stroke="#9b5938" stroke-width="10" opacity=".44" clip-path="url(#tabby-flanks)"/>
<path d="M1520 690Q1501 677 1476 692Q1453 709 1441 724Q1433 742 1452 753Q1479 765 1501 738Q1511 724 1533 719Z M1628 687Q1650 679 1674 697Q1704 720 1702 747Q1697 763 1682 775Q1660 790 1638 778Q1620 766 1626 751Q1634 740 1652 741Q1643 732 1626 729Z" fill="url(#tabby-coat)"/>
<path d="M1492 853Q1515 844 1542 857M1585 854Q1614 843 1643 854" stroke="#e2ac75" stroke-width="8" stroke-linecap="round" opacity=".65"/>
<path d="M649 755l40-78 14 8-41 76z M685 669l14-8 15 6 5 13-10 11-18-7z M1472 739l-30-78-12 6 29 78z M1426 653l12-10 18 4 6 13-9 14-14-3z" fill="#77727e"/>
<path d="M642 745Q647 726 667 725Q685 729 689 744Q686 760 673 765Q650 771 643 756Z" fill="url(#cream-fur)"/>
<path d="M1440 720Q1444 704 1461 702Q1477 703 1487 717Q1487 733 1473 740Q1457 741 1447 733Z" fill="#d8aa77"/>
</g><g transform="translate(0 57)"><use href="#cast" clip-path="url(#left)"/><use href="#cast" clip-path="url(#right)"/></g></svg>""")
fallback=''.join(fx);ET.fromstring(fallback)
s=s.replace(old,"data:image/svg+xml;base64,"+base64.b64encode(fallback.encode()).decode(),1)
runtime_parts=["stage-i18n.js","drum-motion.js","led-results.js","stage-motion.js","retro-stage.js","cat-costumes.js","cat-motion.js","draw-audio.js","demo-draw.js","preview-motion.js"]
s=s.replace("async function DS(n){","const stageMessages="+json.dumps(locales,ensure_ascii=False,separators=(",",":"))+";\n"+phase4_bundle+"\n"+(formal/"physical.js").read_text()+"\n"+"\n".join((p/"design"/part).read_text() for part in runtime_parts)+"\nasync function DS(n){",1)
start=s.index("xS(o,t,e),TS(s,i,e)")
end=s.index("function ou(n)",start)
s=s[:start]+"xS(o,t,e);registerHostMotion(n,o,kittenHostBody(s,e,t,o),t,e)}"+s[end:]
for old,new in [
 ('antialias:!0,alpha:!1,preserveDrawingBuffer:!0','antialias:!1,alpha:!1,preserveDrawingBuffer:!0'),
 ('_S(r,n.clientWidth/n.clientHeight),PS(r),su(r,e,!1),su(r,e,!0)','retroStage(r);const balls=retroMachine(r);su(r,e,!1),su(r,e,!0)'),
 ('t.setPixelRatio(Math.min(Math.max(1.1,window.devicePixelRatio),2,2700/g))','t.setPixelRatio(Math.min(.95,1780/g))'),
 ('r.background=pS(g,v,m)','r.background=retroBackground()'),
 ('return p.observe(n),()=>{p.disconnect(),r.traverse','const cleanup=playStagePreview(n,t,r,i,balls);return p.observe(n),()=>{cleanup();disposeHostMotion(r);p.disconnect();const released=new Set(),drop=a=>{if(a&&!released.has(a)){released.add(a);a.dispose()}};r.traverse'),
 ('g.geometry.dispose(),g.material.map?.dispose(),g.material.matcap?.dispose(),g.material.dispose()','drop(g.geometry),(Array.isArray(g.material)?g.material:[g.material]).forEach(m=>{drop(m.map);drop(m.matcap);drop(m)})')]:
 assert s.count(old)==1,old
 s=s.replace(old,new,1)
s,n=re.subn(r'<h1><img[^>]*alt="Meow Lotto"[^>]*></h1>',r'<h1>MEOW LOTTO</h1>',s)
assert n==2,n
lights_start='s=new Ra("#fff2dc",2.05)'
lights_end='r.add(s,o,a,new Tg("#fffbf7","#d5c1d3",1.16))'
start=s.index(','+lights_start,s.index("async function DS(n){"))
end=s.index(lights_end,start)+len(lights_end)
s=s[:start]+';studioKeys(r)'+s[end:]
# Keep the original headset silhouettes but use muted finishes against the soft keys.
a=s.index('function MS(n){')
b=s.index('function jh(n,t,e)',a)
headset=s[a:b]
assert headset.count('"#f2eadd"')==1
headset=headset.replace('"#f2eadd"','"#786977"').replace('"#b29d91"','"#a99282"').replace('"#645453"','"#332d3b"')
s=s[:a]+headset+s[b:]
# Replace the legacy inactive controls with a two-level demo presenter desk.
header=re.search(r'<header>(.*?)</header>',s)
assert header and header[1].count('class="tools"')==2
head=re.search(r'<h1>MEOW LOTTO</h1>',header[1])[0]
controls=re.search(r'<section class="controls" aria-label="Prize draw controls">.*?</section>',s)
assert controls and (header[1]+controls[0]).count(' disabled')==7
settings_icon='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16"/><path d="M8 5v4m8 1v4m-5 1v4" stroke-width="2.5"/></svg>'
def word(key):
 return html.escape(locales["en"][key],quote=True)
def textkey(key):
 return ' data-stage-text="'+key+'"'
def aria(key):
 return ' aria-label="'+word(key)+'" data-stage-aria="'+key+'"'
def text_node(tag,key,attributes=""):
 return '<'+tag+attributes+textkey(key)+'>'+word(key)+'</'+tag+'>'
def how_many(n):
 key="oneWinner" if n==1 else "batch" if n>5 else "winners"
 return '<option value="'+str(n)+'"'+(' selected' if n==3 else '')+' data-stage-count-text>'+word(key).format(n=n)+'</option>'
language_ui=('<div class="host-language"><label for="stage-language">Language <span lang="zh-CN">/ 语言</span></label>'
             '<div class="draw-select"><select id="stage-language" data-stage-language>'
             '<option value="en" lang="en">English</option><option value="zh-CN" lang="zh-CN">简体中文</option>'
             '</select></div></div>')
show_tools=('<section class="host-group" aria-labelledby="show-tools-label">'+text_node("h3","presentation",' id="show-tools-label"')
            +'<div class="host-actions"><label class="host-check"><input type="checkbox" data-demo-sound checked>'+text_node("span","sound")+'</label>'
            +text_node("button","fullscreen",' type="button" data-stage-fullscreen')
            +text_node("button","pause",' type="button" data-stage-pause disabled="disabled"')
            +text_node("button","test",' type="button" data-stage-mix disabled="disabled"')+'</div>'
            +text_node("p","loading",' class="host-note" data-stage-status role="status"')
            +'<p class="host-note" data-stage-fullscreen-status role="status" hidden></p>'
            '<p class="host-note" data-demo-sound-status role="status" hidden></p></section>')
mode_ui=('<section class="host-group host-mode">'+text_node("label","mode",' for="stage-live-mode"')+
         '<div class="draw-select"><select id="stage-live-mode" data-live-mode>'
         +text_node("option","sampleMode",' value="demo"')+text_node("option","liveMode",' value="live"')
         +'</select></div>'+text_node("p","spaceHint",' class="host-note"')+'</section>')
audio_ui=('<div class="host-volume">'+text_node("label","musicVolume",' for="stage-live-volume"')
          +'<output data-volume-value for="stage-live-volume">58%</output>'
          '<input id="stage-live-volume" data-live-volume type="range" min="0" max="100" value="58"></div>')
show_tools=show_tools.replace('</section>',audio_ui+'</section>',1)
tool_map=[("participants","people",""),("importList","people","import"),("prizeSetup","prizes",""),
          ("bonus","prizes","bonus"),("history","history",""),("export","history","")]
future_tools=('<section class="host-group" aria-labelledby="event-tools-label">'
              +text_node("h3","eventSetup",' id="event-tools-label"')
              +'<div class="host-actions">'
              +''.join(text_node("button",word_key,f' type="button" data-manager-tab="{target}" data-manager-focus="{focus}"') for word_key,target,focus in tool_map)
              +'</div>'+text_node("p","localOnly",' class="host-note"')+'</section>')
disclosure=('<details class="host-console"><summary>'+settings_icon+text_node("span","controls")+'</summary>'
            '<div class="host-panel">'+text_node("h2","controls")+language_ui+mode_ui+show_tools+future_tools+'</div></details>')
demo_ui=('<section class="draw-dock"'+aria("drawControls")+'>'
         '<div class="draw-demo-mark" id="stage-demo-mode">'+text_node("span","demo",' data-only-demo')+text_node("small","roster",' data-demo-roster data-only-demo')
         +text_node("span","liveLabel",' class="live-mark" data-only-live')+text_node("small","liveLoading",' data-live-roster data-only-live')+'</div>'
         '<div class="draw-field" data-only-demo>'+text_node("label","prize",' for="stage-demo-prize"')+'<div class="draw-select">'
         '<select id="stage-demo-prize" data-demo-prize>'
         +''.join(text_node("option",choice,' value="'+choice+'"') for choice in ("first","second","third"))
         +'</select></div></div>'
         '<div class="draw-field" data-only-demo>'+text_node("label","count",' for="stage-demo-count"')+'<div class="draw-select">'
         '<select id="stage-demo-count" data-demo-count>'
         +''.join(how_many(n) for n in (1,2,3,4,5,6,8))+'</select></div></div>'
         '<div class="draw-field" data-only-live>'+text_node("label","prize",' for="stage-live-prize"')
         +'<div class="draw-select"><select id="stage-live-prize" data-live-prize disabled></select></div></div>'
         '<div class="draw-field" data-only-live>'+text_node("label","count",' for="stage-live-count"')
         +'<input type="number" class="draw-live-count" id="stage-live-count" data-live-count min="1" step="1" value="1" disabled></div>'
         '<button type="button" class="draw-launch" aria-describedby="stage-demo-mode" data-demo-start disabled="disabled">'
         '<svg aria-hidden="true"><use href="#paw"></use></svg>'+text_node("span","start")
         +text_node("span","demo",' class="draw-mini-demo" aria-hidden="true" data-only-demo')
         +text_node("span","liveLabel",' class="draw-mini-demo live-mark" aria-hidden="true" data-only-live')
         +'</button>'+disclosure+'<p class="live-note" data-live-note role="status" hidden></p></section>')
led_pager=('<form class="led-pager" data-led-pager hidden'+aria("ledBrowse")+'>'
           '<button type="button" data-led-prev'+aria("ledPrev")+'>‹</button>'
           +text_node("label","ledPage",' for="stage-led-page"')
           +'<input id="stage-led-page" data-led-page type="number" min="1" value="1" step="1" inputmode="numeric">'
           '<span data-led-page-count aria-hidden="true"></span>'
           +text_node("button","ledGo",' type="submit"')
           +'<button type="button" data-led-next'+aria("ledNext")+'>›</button>'
           '<span class="led-reader-status" data-led-page-status role="status"></span></form>')
demo_hud=('<div class="demo-confetti" data-demo-confetti aria-hidden="true"></div>'
          '<section class="demo-hud"'+aria("results")+' data-demo-hud hidden>'
          '<div class="demo-status"><span data-demo-round></span><p role="status" aria-live="polite" tabindex="-1" data-demo-progress></p></div>'
          '<ol class="demo-results" data-demo-results'+aria("sampleWinners")+'></ol>'
          +led_pager+'<div class="demo-decision">'
          +text_node("button","reset",' type="button" class="demo-confirm" data-demo-confirm hidden')
          +text_node("button","cancelDraw",' type="button" class="demo-cancel" data-live-cancel hidden')
          +'</div></section>')
formal_panel=re.sub(r"\s*\n\s*","",(formal/"panel.html").read_text().strip())
assert "'" not in formal_panel
s=s.replace(header[0]+controls[0],'<header>'+head+'</header>'+demo_ui+demo_hud+formal_panel,1)
assert s.count('<details class="host-console">')==1 and '<details class="host-console" open' not in s
s=s.replace('Nm(IS).mount("#app");','Nm(IS).mount("#app");const stageView=document.querySelector(".show");installStageLanguage(stageView);installPresenterChrome(stageView);const stageFormal=stagePhaseFour.mount(stageView,stageText,()=>stageLanguage,stageLocaleEvent);loadFormalPhysics();',1)
s=s.replace('"aria-label":"'+locales["en"]["scene"]+'"','"aria-label":"'+locales["en"]["scene"]+'","data-stage-aria":"scene"',1)
# Place the lens at the hosts' eye line. Keep pitch at zero, including on resize.
# A small off-axis projection holds the floor margin without tilting the camera.
camera='const l=2.26;i.position.set(0,5.78,32),i.lookAt(0,l,0)'
framing='const m=Math.max(1,1.435*v/g);i.fov=2*Math.atan(5*m/c)*180/Math.PI,i.aspect=g/v,i.updateProjectionMatrix()'
assert s.count(camera)==s.count(framing)==1
s=s.replace(camera,'const l=2.06;i.position.set(0,l,15.1),i.lookAt(0,l,0)',1)
s=s.replace(framing,'const m=Math.max(3.64,6.47*v/g);i.fov=2*Math.atan(m/c)*180/Math.PI,i.setViewOffset(g,v,0,-.285*v/m,g,v)',1)
s=s.replace('<header><h1>MEOW LOTTO</h1></header>', '', 1)
s=s.replace('<h1>MEOW LOTTO</h1>', '', 1)
s=s.replace('<title>Meow Lotto</title>', '<title>Stage Preview</title>', 1)
font_dir=p/"design"/"fonts"
font_rules=[]
for weight,style in ((400,"Regular"),(700,"Bold")):
 encoded=base64.b64encode((font_dir/f"StageHan-{style}.woff2").read_bytes()).decode()
 font_rules.append(f'@font-face{{font-family:"Stage Han";src:url(data:font/woff2;base64,{encoded}) format("woff2");font-weight:{weight};font-display:swap}}')
s=s.replace('</style>','\n'.join(font_rules)+(p/'design/retro-stage.css').read_text()+(formal/'formal.css').read_text()+'</style>',1)
assert s.count("4.18*i")==1 and s.count("0,2.922,.052")==1
s=s.replace("4.18*i","3.67*i").replace("0,2.922,.052","0,2.434,.052")
assert '<script type="module"' in s
s=s.replace('<script type="module"','<script src="./gsap.js"></script><script type="module"',1)
(p/'dist/index.html').write_text(s)
for vendor in ("gsap.js","rapier.mjs","third-party-licenses.txt"):
 shutil.copyfile(formal/"vendor"/vendor,p/"dist"/vendor)
(p/'dist/font-license.txt').write_bytes((font_dir/'OFL-Stage-Han.txt').read_bytes())
base=baseline
def cat_head(src):return src.split("function su(",1)[1].split("xS(o,t,e)",1)[0]
assert cat_head(base).replace("4.18*i","3.67*i").replace("0,2.922,.052","0,2.434,.052")==cat_head(s)
assert s.count("kittenHostBody(s,e,t,o)")==1
# One launcher, two deliberately distinct modes, and no legacy form.
assert controls[0] not in s and s.count('id="stage-live-mode"')==1
assert s.count('data-event-confirm>')==1 and 'stagePhaseFour.mount(' in s
assert s.count('data-demo-start disabled="disabled"')==1 and s.count('id="stage-demo-count"')==1
assert s.count('data-demo-confirm hidden')==1 and 'installDemoDraw(canvas,scene,ballMeshes' in s
assert '<h1' not in s and '<title>Stage Preview</title>' in s
assert s.count('data-stage-mix')>=2 and 'playStagePreview(n,t,r,i,balls)' in s
print('Phase 4 local-first draw build; demo and live controls verified.')
