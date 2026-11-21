export type ArticleCategory = 'routine' | 'feelings' | 'play' | 'sleep' | 'screens';

export type Article = {
  id: string;
  category: ArticleCategory;
  minutes: number;
  en: { title: string; summary: string; body: string[] };
  sw: { title: string; summary: string; body: string[] };
};

export const articles: Article[] = [
  {
    id: 'bedtime-routine',
    category: 'routine',
    minutes: 3,
    en: {
      title: 'A calm bedtime starts with a routine',
      summary: 'The same few steps, in the same order, every night. Predictability helps a child let go of the day.',
      body: [
        'Children settle more easily when bedtime looks the same each night. The routine itself matters more than the exact time on the clock.',
        'Pick three or four steps and keep the order: for example bath, pyjamas, one story, lights out. When every night follows the same pattern, the steps themselves start to signal that sleep is coming.',
        'Keep the last step quiet and connection-focused — a story, a short chat about tomorrow, a goodnight phrase you always say. Save the chat for earlier if it winds your child up.',
        'Expect some pushback the first nights. Calmly repeat the routine rather than negotiating it, and within a week or two most children stop testing it.',
        'One thing that helps: end the routine while your child is still awake, so they learn to fall asleep on their own rather than needing you there.',
      ],
    },
    sw: {
      title: 'Usingizi tulivu unaanza na ratiba',
      summary: 'Hatua chache zilezile, kwa mpangilio uleule, kila usiku. Utabiri unamsaidia mtoto kuachana na siku.',
      body: [
        'Watoto hulala kwa urahisi zaidi afu usiku unavyofanana kila siku. Ratiba yenyewe ni muhimu zaidi kuliko saa kamili kwenye saa.',
        'Chagua hatua tatu au nne na utunze mpangilio: kwa mfano kuoga, kuvaa nguo za kulalia, hadithi moja, kuzima taa. Kila hatua inawaambia watoto kwamba usingizi unakaribia.',
        'Fanya hatua ya mwisho iwe tulivu na ya kujali — hadithi, mazungumzo mafupi kuhusu kesho, au maneno ya usiku wa kila mara. Kama mazungumzo yanamchochea, yawe mapema zaidi.',
        'Tarajia upinzani kidogo siku za kwanza. Rudia ratiba kwa utulivu badala ya kujadiliana nayo; ndani ya wiki moja au mbili watoto wengi huacha kuijaribu.',
        'Jambo moja linalosaidia: maliza ratiba mtoto akiwa bado amelala, ajifunze kulala mwenyewe badala ya kuhitaji uwepo wako.',
      ],
    },
  },
  {
    id: 'big-feelings',
    category: 'feelings',
    minutes: 4,
    en: {
      title: 'When big feelings take over',
      summary: 'Tantrums are not bad behaviour — they are a child showing you their brain is overwhelmed. Here is what helps.',
      body: [
        'A tantrum is not a choice. In a meltdown, the thinking part of a young child’s brain is temporarily offline, and reasoning with them rarely works.',
        'Your first job is to stay calm and keep them safe. Lower your voice, get down to their level, and name what you see: “You’re really angry. You wanted to keep playing.”',
        'Naming a feeling actually helps calm it. A child who feels understood settles faster than one who is corrected or ignored.',
        'Don’t teach during the storm. Save the lesson for later, when you are both calm: “Next time you feel like that, you can tell me with words.”',
        'Afterwards, reconnect warmly. A hug and “I love you even when you’re angry” tells them the relationship is bigger than the feeling — and that is what slowly builds self-control.',
      ],
    },
    sw: {
      title: 'Hisia kubwa zinapochukua uongozi',
      summary: 'Kukasirika sio tabia mbaya — ni mtoto anakuonya kwamba ubongo wake umejaa. Haya ndiyo yanayosaidia.',
      body: [
        'Kukasirika si uamuzi wa mtoto. Wakati wa vurugu, sehemu ya ubongo inayofikiri inazimwa kwa muda, kwa hiyo kumshawishi kwa busara mara nyingi haifanyi kazi.',
        'Kazi yako ya kwanza ni kutulia na kuhakikisha mtoto salama. Shusha sauti yako, tulia kwenye kiwango chake, na useme unachokiona: “Umekasirika sana. Ulikuwa unataka kuendelea kucheza.”',
        'Kutaja hisia kunaisaidia kutuliza. Mtoto anayehisi kwamba ameeleweka hutuliza haraka kuliko anayekosolewa au kupuuzwa.',
        'Usifundishe wakati wa dhoruba. Achia somo la baadaye, mkianua wote: “Kesho ukihisi hivyo, niambie kwa maneno.”',
        'Baadaye, rejea upya kwa upendo. Kukumbatia na “Nakupenda hata ukiwa umekasirika” humwambia kuwa mahusiano ni makubwa kuliko hisia — na hiyo ndiyo inayoijenga kujitawala taratibu.',
      ],
    },
  },
  {
    id: 'ten-minute-play',
    category: 'play',
    minutes: 3,
    en: {
      title: 'Ten minutes of play that changes the day',
      summary: 'A short stretch of child-led play each day builds cooperation better than any reward chart.',
      body: [
        'Set aside ten minutes a day where your child leads the play and you follow. No phone, no directions, no questions — just describing and joining in.',
        'This kind of play fills your child’s connection tank. A child who feels connected cooperates more, argues less, and handles “no” better through the rest of the day.',
        'Let them choose the game, even if it seems silly or repetitive. Following their lead tells them their ideas matter.',
        'Praise what you notice instead of steering: “You built that tower so tall.” Coaching works the same way — small, steady attention beats grand gestures.',
        'If ten minutes feels impossible today, do three. The consistency counts more than the length.',
      ],
    },
    sw: {
      title: 'Dakika kumi za mchezo zinazobadilisha siku',
      summary: 'Muda mfupi wa mchezo mtoto anayeongoza kila siku huujenga ushirikiano zaidi kuliko chati yoyote ya zawadi.',
      body: [
        'Weka dakika kumi kwa siku ambapo mtoto ndiye anayeongoza mchezo nawe unamfuata. Bila simu, bila maagizo, bila maswali — eleza tu na shiriki.',
        'Aina hii ya mchezo humjaza mtoto hisia ya kuwa ameunganishwa nawe. Mtoto anayehisi umoja hushirikiana zaidi, kugombana kidogo, na kuvumilia “hapana” vizuri siku nzima.',
        'Mwache achague mchezo, hata kama unaonekana pumbao au unaofanana kila siku. Kumfuata mwongozo wake humjulia kuwa mawazo yake ni muhimu.',
        'Sifu unachokiona badala ya kuelekeza: “Umejenga mnara huo mrefu mno.” Ufundishi hufanya kazi vivyo hivyo — makini madogo ya kila siku yanazidi matukio makubwa.',
        'Kama dakika kumi leo ni vigumu, fanya tatu. Utofuatiliaji wa mara kwa mara ni muhimu zaidi kuliko urefu.',
      ],
    },
  },
  {
    id: 'sleep-battles',
    category: 'sleep',
    minutes: 4,
    en: {
      title: 'When your child keeps getting out of bed',
      summary: '“One more story. I’m thirsty. I’m scared.” A gentle, consistent plan ends the bedtime battles.',
      body: [
        'Getting out of bed again and again is a habit, and habits respond to calm repetition — not anger or new rules every night.',
        'Before bedtime, agree on the plan together: how many stories, one glass of water on the bedside, what happens if they get up.',
        'When they appear at the door, walk them back quietly and warmly. Say little — a long conversation is a reward. Every single time, same calm response.',
        'The first few nights may be many trips. That is normal and it is the habit being tested. Gently persisting is what makes night five easier than night one.',
        'Praise the mornings after: “You stayed in your bed last night — you’re getting so good at this.” Children repeat what gets noticed.',
      ],
    },
    sw: {
      title: 'Mtoto anapojirudia kutoka kitandani',
      summary: '“Hadithi moja nyingine. Niu nyongwa. Naogopa.” Mpango tulivu na thabiti humaliza vita za kulala.',
      body: [
        'Kuondoka kitandani mara kwa mara ni tabia, na tabia hujibadilisha kwa utulivu na kurudiwa — sio kwa hasira au kanuni mpya kila usiku.',
        'Kabla ya kulala, kubaliani kuhusu mpango: hadithi ngapi, glasi moja ya maji pembezoni, na kitakitokea akipanda kitandani.',
        'Akapofika kwenye mlango, mrudishe kimya na kwa upole. Semeni kidogo — mazungumzo marefu ni zawadi. Kila mara, jibu lile la kutulia.',
        'Usiku wa kwanza kunaweza kuwa na safari nyingi. Hiyo ni kawaida — ndiyo tabia inapojipima. Kuendelea kwa upole ndiyo kunachofanya usiku wa tano kuwa rahisi kuliko wa kwanza.',
        'Sifu asubuhi iliyofuata: “Ulikaa kitandani usiku uliopita — unaendelea kuwa hodari.” Watoto hurudia kinachosifiwa.',
      ],
    },
  },
  {
    id: 'screen-time',
    category: 'screens',
    minutes: 4,
    en: {
      title: 'Screen time without the fight',
      summary: 'Screens are part of life. Clear, predictable boundaries keep them from becoming a daily battle.',
      body: [
        'The problem is rarely the screen itself — it is the stopping. Children struggle with transitions, especially from something exciting to something ordinary.',
        'Decide the rules when everyone is calm, not when the show is ending. When does screen time happen, for how long, and what comes after?',
        'Give warnings before the end: “Five more minutes, then we turn it off.” A visible countdown or timer does the arguing for you — the timer is the “bad guy”, not you.',
        'Have the next activity ready. “Screens off, then snack, then outside” works better than switching off into nothing.',
        'Habits spread: children copy what they see. Screens-off family moments — meals, the hour before bed — are easier to keep when you follow them too.',
      ],
    },
    sw: {
      title: 'Muda wa skrini bila vurugu',
      summary: 'Skrini ni sehemu ya maisha. Mpaka bayana na unaojibwe unazuia kuwa vita vya kila siku.',
      body: [
        'Tatizo mara nyingi si skrini yenyewe — ni kumalizia. Watoto hupambana na kubadilisha shughuli, hasa kutoka jambo la kusisimua kwenda la kawaida.',
        'Amua kanuni wote mkiwa ametulia, sio wakati kipindi kinamalizia. Muda wa skrini unafanyika lini, kwa muda gani, na nini kinafuata?',
        'Toa onyo kabla ya mwisho: “Dakika tano zaidi, kisha tunazima.” Kipima muda kinachojionesha hujadilisha kwa niaba yako — kipima muda ndiye “mvurugaji”, si wewe.',
        'Weka shughuli ya pili tayari. “Skrini inazimwa, kisha chakula cha mchana, kisha nje” inafanya kazi zaidi kuliko kuzima kwa kupuuzia.',
        'Tabia huenea: watoto hufuata wanachokiona. Nyakati za familia bila skrini — mlo, saa moja kabla ya kulala — huwa rahisi kuendelea nawe pia unazifuata.',
      ],
    },
  },
];
