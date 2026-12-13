/**
 * Sample labelled pairs for the Evaluate page, written for this project.
 * For each of four topics: a source text, a near copy, a light paraphrase and a heavy paraphrase
 * (all label 1, copied), plus an independent text on the same topic (label 0). Four cross-topic
 * pairs (label 0) complete the set. They demonstrate the page; they are not a research dataset.
 */
const T = {
  photo: {
    source: 'Photosynthesis is the process plants use to turn light into chemical energy. Inside the chloroplasts, chlorophyll absorbs sunlight, which powers the conversion of carbon dioxide and water into glucose. Oxygen is released as a by-product, and the glucose is stored as starch or used to fuel growth.',
    copy: 'Photosynthesis is the process plants use to turn light into chemical energy. Inside chloroplasts, chlorophyll absorbs sunlight, which powers the conversion of carbon dioxide and water into glucose. Oxygen is released as a by-product, and the glucose is stored as starch or used for growth.',
    light: 'Plants use photosynthesis to turn light into chemical energy. Chlorophyll inside the chloroplasts absorbs sunlight, and this energy converts carbon dioxide and water into glucose. Oxygen is given off as a by-product, while the glucose is either stored as starch or used to fuel growth.',
    heavy: 'Green plants make their own food from sunshine. A green pigment in tiny structures within their cells captures the light, and that captured energy joins airborne CO2 with water to build sugar. The plant keeps the sugar for later or burns it to grow, giving off oxygen along the way.',
    other: 'Not all photosynthesis looks the same. Desert plants such as cacti open their pores only at night to save water, storing carbon as an acid until morning. Many tropical grasses, including maize and sugarcane, concentrate carbon in special cells, which lets them grow quickly in heat and bright light.',
  },
  volcano: {
    source: 'Volcanoes form where molten rock, called magma, rises from deep inside the Earth. Most are found along the edges of tectonic plates, where plates pull apart or one slides beneath another. When pressure from gas and magma builds up, it can break through the crust and erupt as lava, ash and gas.',
    copy: 'Volcanoes form where molten rock, called magma, rises from deep within the Earth. Most are found along the edges of tectonic plates, where plates pull apart or one slides under another. When pressure from gas and magma builds up, it can break through the crust and erupt as lava, ash and gas.',
    light: 'A volcano forms where magma, which is molten rock, rises from deep inside the Earth. Most volcanoes sit along the edges of tectonic plates, where the plates move apart or one plate slides beneath another. When gas and magma pressure builds, it can break through the crust and erupt as lava, ash and gas.',
    heavy: 'Molten material from far below the surface pushes upward and sometimes reaches the open air. This tends to happen near the boundaries between the huge slabs that make up the planet\'s outer shell. Trapped gases raise the pressure until the rock above gives way, and the result is an outburst of glowing rock and dust.',
    other: 'Iceland sits on the Mid-Atlantic Ridge and has around thirty active volcanic systems. In 2010 an eruption under the Eyjafjallajokull glacier sent an ash cloud across Europe and grounded flights for days. Heat from the same underground activity now warms most of the country\'s homes.',
  },
  press: {
    source: 'Around 1440, Johannes Gutenberg developed a printing press with movable metal type. Before this, books were copied by hand, which made them rare and expensive. The press allowed many identical copies to be produced quickly, so books became cheaper, literacy spread, and new ideas could travel across Europe within a few years.',
    copy: 'Around 1440, Johannes Gutenberg developed a printing press with movable metal type. Before this, books were copied by hand, which made them rare and costly. The press allowed many identical copies to be produced quickly, so books became cheaper, literacy spread, and new ideas could travel across Europe in a few years.',
    light: 'Johannes Gutenberg developed a printing press that used movable metal type around 1440. Until then, books had to be copied by hand, so they were rare and expensive. Because the press could produce many identical copies quickly, books became cheaper, more people learned to read, and new ideas travelled across Europe within a few years.',
    heavy: 'In the middle of the fifteenth century a German goldsmith found a way to reuse individual cast letters to stamp out pages. Hand-written manuscripts had been scarce luxuries; suddenly the same text could be turned out by the hundred. Reading grew more common and fresh thinking reached distant cities far faster than before.',
    other: 'Printing in East Asia is much older than in Europe. Woodblock printing was used in China by the seventh century, and the Diamond Sutra, printed in 868, is often cited as the oldest dated printed book. In Korea, movable metal type was used to print the Jikji in 1377.',
  },
  bacteria: {
    source: 'Antibiotic resistance happens when bacteria change so that the medicines used to kill them no longer work. Every time antibiotics are used, sensitive bacteria die while resistant ones survive and multiply. Overuse in medicine and farming speeds up this process, which is why doctors avoid prescribing antibiotics for viral infections such as colds.',
    copy: 'Antibiotic resistance happens when bacteria change so that the medicines used to kill them no longer work. Each time antibiotics are used, sensitive bacteria die while resistant ones survive and multiply. Overuse in medicine and farming speeds up the process, which is why doctors avoid prescribing antibiotics for viral infections like colds.',
    light: 'When bacteria change so that the drugs meant to kill them stop working, we call it antibiotic resistance. Whenever antibiotics are used, the sensitive bacteria die but the resistant ones survive and multiply. Overusing antibiotics in medicine and farming speeds this up, so doctors avoid giving antibiotics for viral infections such as colds.',
    heavy: 'Germs can evolve defences against the drugs we rely on. Each dose wipes out the vulnerable microbes and leaves the tougher ones to breed, so hardy strains slowly take over. Careless prescribing and heavy use on livestock make matters worse, which is why these drugs are kept away from illnesses caused by viruses.',
    other: 'Alexander Fleming noticed in 1928 that mould had killed the bacteria growing on one of his culture plates. The mould produced penicillin, but it took more than a decade, and the work of Howard Florey and Ernst Chain, before the drug could be made in large amounts and used to treat infections.',
  },
};

const topics = [['photo', 'Photosynthesis'], ['volcano', 'Volcanoes'], ['press', 'Printing press'], ['bacteria', 'Antibiotic resistance']];

export const SAMPLE_PAIRS = [
  ...topics.flatMap(([key, topic]) => [
    { first: T[key].source, second: T[key].copy, label: 1, kind: `${topic}: near copy` },
    { first: T[key].source, second: T[key].light, label: 1, kind: `${topic}: light paraphrase` },
    { first: T[key].source, second: T[key].heavy, label: 1, kind: `${topic}: heavy paraphrase` },
    { first: T[key].source, second: T[key].other, label: 0, kind: `${topic}: independent, same topic` },
  ]),
  ...topics.map(([key, topic], i) => {
    const [nextKey, nextTopic] = topics[(i + 1) % topics.length];
    return { first: T[key].source, second: T[nextKey].source, label: 0, kind: `${topic} vs ${nextTopic}` };
  }),
];
