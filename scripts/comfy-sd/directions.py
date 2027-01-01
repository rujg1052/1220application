"""루(c01) 원화에 실제로 쓴 지시문. 다른 캐릭터는 의상 묘사만 바꿔서 씀.
1) SD_STYLE+SD_POSE: 스탠딩 → SD 원화  2) FIX: SD 원화+스탠딩 → 의상 바로잡은 정면  3) DIRS: 정면 → 나머지 네 방향
셋 다 comfy.run(comfy.edit_graph([그림들], 지시문, seed=…)) 로 실행"""
SD_STYLE = ('Redraw this exact character as a 16-bit era Japanese tactical RPG battle sprite, super-deformed chibi proportions, 3 heads tall, big head, '
         'small sturdy body, crisp pixel art with visible square pixels, limited palette, dark colored outline, clean cel shading with 3 tones. '
         'Keep the same design: brown bob hair, green eyes, blue cape and scarf with gold round brooch, silver breastplate, silver shoulder armor and gauntlets, '
         'blue tunic with gold trim, brown belt, dark trousers, brown folded leather boots. ')
SD_POSE = ('Full body, standing facing the viewer, feet apart, holding the longsword with golden crossguard in the right hand with the blade pointing down to the side, '
        'left arm relaxed. Centered, whole body, cape and sword inside the frame, plain flat light gray background, no shadow, no text.')
FIX=('Image 1 is a chibi game character. Image 2 is the official costume design of the same character. Redraw the chibi character of image 1, keeping its 2.5-head chibi proportions, clean outlines and flat cel shading, '
'but correct the costume to match image 2: gold round brooch on the scarf at the left side of the image, one large rounded silver pauldron with a round disc on the shoulder at the right side of the image, blue scarf draped over the other shoulder, silver breastplate, silver gauntlets, blue tunic with gold trim, brown belt, dark trousers, brown folded boots, long blue cape. '
'Strict front view, symmetrical stance, body and face pointing straight at the viewer, feet apart. Her hand at the left side of the image holds a broad longsword with golden crossguard, blade pointing diagonally down and outward toward the lower left, not crossing her legs. Large open green eyes, calm face. Full body, flat light gray background.')
P='Keep this exact chibi character: same size, same head-to-body proportions, same armor, same outfit, same colors, clean outlines, flat cel shading, same flat light gray background. Full body, feet apart, both boots visible below the cape. '
S='One hand holds the broad longsword with golden crossguard, the blade points diagonally down toward the lower left corner. '
DIRS={'fl':P+S+'Three-quarter view: her whole body, head and feet are turned toward the left side of the image.',
'left':P+S+'Strict side profile view: she faces the left edge of the image, whole body, face and feet seen exactly from the side.',
'bl':P+S+'Back three-quarter view: seen from behind, she walks away toward the upper left. Back of the brown bob hair and the blue cape are visible, face not visible. The whole sword is clearly visible at the left side, held in her silver gauntlet.',
'back':P+S+'Rear view: seen directly from behind. Back of the brown bob hair and the blue cape are visible, face not visible. Her silver gauntlet sticks out from the cape at the left side and holds the sword, whole blade clearly visible outside the cape.'}
