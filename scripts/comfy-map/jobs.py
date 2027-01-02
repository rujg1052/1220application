from PIL import Image
STY='Hand-painted anime fantasy RPG game asset, crisp cel shading, thin clean dark outline, rich small details, light from the upper left, soft natural colors'
GR='Plain flat solid light gray background, no ground, no cast shadow, no text, no characters.'
MG='Plain flat solid bright magenta background, no ground, no cast shadow, no text, no characters.'
def obj(s,bg=GR): return f'{STY}. A single {s}, seen from a slightly elevated three-quarter front view, whole object visible, centered, filling most of the image with a small margin. {bg}'
def grid(items,bg=GR): return (f'{STY}. Game item sheet: exactly six separate objects in a neat grid of 3 columns and 2 rows, wide empty gaps between them, each object whole and similar in size, seen from a slightly elevated three-quarter front view. '
  f'Top row from left to right: {items[0]}; {items[1]}; {items[2]}. Bottom row from left to right: {items[3]}; {items[4]}; {items[5]}. {bg}')
def tex(s): return f'Hand-painted anime fantasy RPG game texture, soft cel shading. Top-down ground texture filling the entire image edge to edge: {s}. Viewed straight from above, flat uniform lighting, evenly distributed fine detail, no large objects, no border, no vignette, no horizon, no text, no characters.'
T={}
# 1장 봄 숲
T['f_tree1']=obj('lush green oak tree with a wide layered crown of many small leaf clusters and a thick brown trunk with roots')
T['f_tree2']=obj('tall green beech tree with an oval crown of many layered leaf clusters, slim brown trunk')
T['f_tree3']=obj('cherry blossom tree in full bloom with soft pink layered flower clusters and a dark brown curved trunk')
T['f_tree4']=obj('tall fir conifer tree with layered deep green branches and short brown trunk')
T['f_tree5']=obj('young white birch tree with light yellow-green leaf clusters and a white bark trunk')
T['f_bush']=grid(['a round green bush','a green bush with small white flowers','a green bush with red berries','a clump of fern leaves','a clump of tall green grass','a small green sapling'])
T['f_prop']=grid(['a gray boulder with green moss','a tree stump with small mushrooms','a fallen mossy log','a cluster of red mushrooms with white dots','a blank wooden signpost','a wooden post with a hanging glowing lantern'])
T['f_small']=grid(['a low patch of white daisies with green leaves','a low patch of pink wildflowers with green leaves','a low patch of yellow buttercups with green leaves','a low patch of bluebell flowers with green leaves','a few small gray pebbles with grass','a small tuft of green grass'])
T['f_prop2']=grid(['a short section of rustic wooden fence','a wooden crate','a wooden barrel','a pile of firewood logs','a small broken wooden cart','a small stone shrine lantern with moss'])
# 2장 가을 숲
T['a_tree1']=obj('autumn oak tree with a wide layered crown of orange leaf clusters and a thick brown trunk with roots')
T['a_tree2']=obj('autumn maple tree with layered deep red leaf clusters and a dark brown trunk')
T['a_tree3']=obj('autumn birch tree with golden yellow leaf clusters and a white bark trunk')
T['a_tree4']=obj('old bare leafless twisted tree with many dark brown branches')
T['a_tree5']=obj('tall fir conifer tree with layered dark olive green branches and short brown trunk')
T['a_bush']=grid(['a round orange autumn bush','a round dark red autumn bush','a yellow-brown bush with red berries','a clump of brown dry fern leaves','a clump of tall golden dry grass','a small sapling with orange leaves'])
T['a_prop']=grid(['a gray boulder with fallen orange leaves on it','a hollow tree stump with brown mushrooms','a fallen log covered with orange leaves','three orange pumpkins','a blank crooked wooden signpost','an iron post with a hanging glowing lantern'])
T['a_small']=grid(['a small pile of fallen orange leaves','a small pile of fallen red and yellow leaves','a cluster of brown mushrooms','a low patch of purple wildflowers','a few small gray pebbles with fallen leaves','a small tuft of dry golden grass'])
# 3장 폐허
T['r_tree1']=obj('tall ancient gray stone column with carved capital and square base, cracked, with a little green ivy',MG)
T['r_tree2']=obj('broken ancient gray stone column, snapped in half height, jagged top, with green ivy and rubble at the base',MG)
T['r_tree3']=obj('weathered gray stone statue of an armored knight holding a sword on a square pedestal, mossy',MG)
T['r_tree4']=obj('ruined gray stone gothic arch fragment with green ivy',MG)
T['r_tree5']=obj('dead pale gray leafless tree with twisted roots and hanging green moss',MG)
T['r_prop']=grid(['a pile of gray stone rubble blocks','a cluster of glowing blue crystals','a stone brazier bowl with orange fire','a broken clay urn','an old wet wooden barrel with seaweed','a stone block with green moss'],MG)
T['r_small']=grid(['a flat patch of green moss','a clump of dark green ferns','a few small gray stone chips','a small cluster of glowing blue mushrooms','a clump of teal water reeds','a small clump of green ivy leaves'],MG)
T['r_torch']=obj('iron wall torch with a bright orange flame, front view',MG)
# 4장 하늘
T['s_tree1']=obj('magical tree with layered pale sky-blue and white leaf clusters and a silver trunk',MG)
T['s_tree2']=obj('magical tree with layered golden glowing leaf clusters and a white trunk',MG)
T['s_tree3']=obj('tall elegant white marble column with golden trim',MG)
T['s_tree4']=obj('broken white marble column with golden trim and jagged top, small rubble at the base',MG)
T['s_tree5']=obj('white marble statue of a winged lion sitting on a pedestal with golden trim',MG)
T['s_prop']=grid(['a cluster of glowing golden crystals','a small white marble lantern with a glowing star inside','a white marble block with golden trim','a round bush with pale blue leaves','a golden star-shaped ornament on a stand','a small fluffy white cloud puff'],MG)
T['s_small']=grid(['a low patch of white star-shaped flowers with pale teal leaves','a low patch of light blue flowers with pale teal leaves','a tuft of pale blue glowing grass','a few small golden crystal shards','a few small white marble chips','a tiny fluffy white cloud puff'],MG)
# 바닥
T['g_f']=tex('dense fresh green meadow grass, countless short soft grass blades, gentle mix of medium green tones, a few tiny clover leaves')
T['g_a']=tex('dense dry olive-gold autumn grass, countless short soft blades, a few tiny fallen leaves, muted warm tones')
T['g_r']=tex('ancient dark blue-gray castle floor of irregular worn flagstones with thin cracks and a little moss in the gaps')
T['g_s']=tex('pale lavender-white marble floor of large worn paving slabs with thin soft gold seams')
T['p_f']=tex('light brown packed dirt path soil with tiny pebbles, soft and low contrast')
T['p_a']=tex('dark brown packed dirt soil with tiny pebbles and a few small fallen orange leaves, low contrast')
T['p_r']=tex('worn deep red royal carpet fabric with a fine subtle woven gold pattern, low contrast')
T['p_s']=tex('warm golden paving stones with fine engraved small star patterns, low contrast')
T['w_r']=tex('deep dark teal-blue calm water surface with soft lighter ripple lines')
T['w_s']=tex('bright blue sky seen from high above with soft scattered wispy white clouds')
T['t_r']=tex('top of a ruined castle wall, large dark slate gray stone blocks, some moss, low contrast')
T['t_s']=tex('dense sea of fluffy white and pale lavender clouds, rounded puffs')
T['f_r']='Hand-painted anime fantasy RPG game texture, soft cel shading. Front view of an old castle wall of dark blue-gray rectangular stone bricks in straight horizontal rows, a few cracks and a little moss, fills the entire image edge to edge, flat uniform lighting, no windows, no text.'
JOBS={k:{'p':v} for k,v in T.items()}
# ---------------- UI ----------------
UI='Fantasy RPG game user interface asset, hand-painted anime style, crisp cel shading, thin clean dark outline, polished antique brass and deep indigo night-sky colors, soft light from above'
def ui(s,bg=MG): return f'{UI}. {s} Perfectly front-facing, flat, symmetrical, whole object visible and centered with a margin. {bg} No letters, no numbers, no icons.'
U={}
U['u_btn']=ui('A single wide empty rectangular game button, aspect ratio 3 to 1, smooth warm golden brass face without any pattern, slim darker bronze border with small ornate corner brackets, slightly rounded corners.')
U['u_btnq']=ui('A single wide empty rectangular game button, aspect ratio 3 to 1, smooth deep indigo violet face without any pattern, slim antique brass border with small ornate corner brackets, slightly rounded corners.')
U['u_panel']=ui('A single large empty square dialog window panel, plain very dark indigo navy interior without any pattern, slim antique brass frame with ornate filigree corners and a tiny star gem on each corner.')
U['u_paper']=ui('A single large empty square sheet of old cream parchment paper, plain interior without any writing, slightly worn darker brown edges, four small brass corner pins.')
U['u_ring']=ui('A single round ornate antique brass ring frame, thin even band with four small star gems at top, bottom, left and right; the inside of the ring is completely filled with the plain magenta background.')
U['u_stick']=ui('A single round flat dark indigo disc with a slim antique brass rim and a small faint engraved compass star with four points.')
U['u_knob']=ui('A single round glossy indigo blue gem button with a thick antique brass rim.')
U['u_bar']=ui('A single very long thin empty horizontal health bar frame, aspect ratio 10 to 1, antique brass border with small pointed ornate end caps, the inside is plain very dark navy.')
U['u_plate']=ui('A single wide empty horizontal name plate ribbon banner, aspect ratio 5 to 1, deep indigo cloth with slim brass trim and pointed ends, plain surface.')
def icons(items): return (f'{UI}. Icon sheet: exactly six separate game icons in a neat grid of 3 columns and 2 rows, wide empty gaps between them, each icon a single bold simple object with a thick dark outline, bright readable colors, similar in size. '
  f'Top row from left to right: {items[0]}; {items[1]}; {items[2]}. Bottom row from left to right: {items[3]}; {items[4]}; {items[5]}. {MG} No letters, no numbers, no frames around the icons.')
U['i_1']=icons(['two crossed silver swords with golden hilts','a wall calendar with red top and a green check mark','a thick cream colored arrow pointing left with brown outline','a shiny gold coin with a star emblem','a silver wrench with a brass handle','a blue eye with golden eyelids'])
U['i_2']=icons(['a golden bell with a blue ribbon and sparkles','a faceted cyan blue diamond gem','a small cozy house with red roof and lit window','an open blue story book with golden cover','a cream envelope with a red wax seal','a rolled parchment scroll with a red ribbon'])
U['i_3']=icons(['a round glass potion bottle with purple liquid','a brown haired knight girl bust with blue cape and silver armor','a bright green lightning bolt','a shiny golden five pointed star','a single silver longsword with blue hilt pointing up','a brass lantern with a glowing star inside'])
JOBS.update({k:{'p':v} for k,v in U.items()})
# ---------------- 배경: 지금 그림의 구도를 지키며 다시 그림 ----------------
RP=('Repaint image 1 as a beautiful, richly detailed anime fantasy RPG background illustration with crisp cel shading and painterly light. Keep exactly the same composition, camera and positions of every main element as image 1, including the horizon line and the empty space where characters will stand. '
    'Add much more fine detail, texture and atmosphere. No people, no text. Scene: ')
SC={'lobby':'a castle terrace at night with two glowing street lamps, stone balustrade, a distant castle with lit windows on a forested hill, full moon, stars and thin clouds, flower pots and ivy near the edges, warm lamplight on the stone floor',
'title':'a castle terrace at night with two glowing street lamps, stone balustrade, a grand distant castle with lit windows, full moon, sky full of stars',
'gacha':'a mystical night sanctuary with a huge glowing golden magic circle in a violet sky between two tall stone pillars, two lamps, and a glowing circular altar on the floor',
'roster':'a castle hall at night with purple stone walls, a tall arched window showing the moon, two red banners, two glowing lamps and a wide red carpet leading forward',
'detail':'a castle chamber at night with purple stone walls, an arched window showing the moon, two red banners, two glowing lamps and a wide red carpet leading forward',
'adventure':'a spring green meadow valley at dusk seen from above, the winding dirt road keeps exactly the same zigzag shape as image 1 from the bottom to the castle at the top, scattered trees, flowers, bushes, rocks and lamps along the road',
'adventure2':'an autumn forest valley at night seen from above, the winding road keeps exactly the same zigzag shape as image 1 from the bottom to the castle at the top, orange and red autumn trees, lamps along the road, purple night sky',
'adventure3':'a sunken ruined kingdom at night in teal moonlight, the winding stone road keeps exactly the same zigzag shape as image 1 from the bottom to the castle at the top, flooded ruins, broken columns, water pools and blue lamps along the road',
'adventure4':'a kingdom in the sky above lavender clouds, the winding marble road keeps exactly the same zigzag shape as image 1 from the bottom to the castle at the top, floating islands, white columns, golden crystals, cloud sea around the road',
'mail':'a cozy mail room with a large wooden wall shelf of pigeonholes filled with letters, a small lamp, and a wooden desk with envelopes in front',
'missions':'a wooden guild quest board on a timber wall with pinned blank cream paper notes, warm candle light at the bottom corners',
'story_dawn':'a meadow road toward a castle at dawn, pink and orange sky, two lamps','story_field':'a green meadow road toward a castle at dusk with a full moon and two lamps',
'story_fog':'a gray foggy night meadow with a dim castle, a pale moon and a single glowing lamp','story_fort':'a castle hall at night with purple stone walls, tall arched window, two red banners, two lamps and red carpet',
'story_night':'a very dark starry night meadow with a distant castle and moon','story_sky':'a pale lavender dreamlike sky field road toward a distant castle with soft clouds, two lamps',
'story_sunken':'a flooded teal ruined castle hall at night with tall arched window, tattered dark banners, two cyan lamps, shallow water on the floor'}
def bgsrc(n): return lambda: Image.open(f'../bgsrc/{n}.png').convert('RGB').resize((688,1536),Image.LANCZOS)
for n,s in SC.items(): JOBS['bg_'+n]={'p':RP+s+'.','imgs':[bgsrc(n)],'size':(688,1536)}
GT='2D game ground tile texture for a cute anime fantasy RPG, flat cel shading, seen straight from above, fills the entire image edge to edge, even distribution, quiet and low contrast so characters stand out. '
JOBS['g_f2']={'p':GT+'Soft medium green meadow lawn with many tiny short grass strokes in slightly lighter and darker green, sparse tiny grass tufts. No flowers, no large leaves, no text.'}
JOBS['g_a2']={'p':GT+'Muted olive and ochre autumn lawn with many tiny short dry grass strokes in slightly lighter and darker tones, sparse tiny grass tufts, a few very tiny orange leaves. No large leaves, no text.'}
JOBS['w_r2']={'p':GT+'Deep dark teal water surface with many small thin lighter ripple arcs scattered evenly. No waves, no foam, no text.'}
JOBS['w_s2']={'p':GT+'Soft sky blue with many small faint white mist wisps scattered evenly. No horizon, no mountains, no text.'}
JOBS['g_r2']={'p':GT+'Old castle floor of large irregular slate blue-gray flagstones with thin dark gaps, a few cracks and tiny moss. No text.'}
