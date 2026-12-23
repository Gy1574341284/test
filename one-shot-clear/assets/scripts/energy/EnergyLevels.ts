// One-stroke recipe book. Coordinates are in the 600 × 720 candy tray (bottom left origin).
// Each tray is hand placed; ids name landmarks rather than a generated grid.
// Seals (plain+goal) are the order; colored cores are optional ingredients, never paid stock.
import type {EnergyKind,EnergyLevel,EnergyNode,EnergyPoint,EnergyWall} from './EnergyTypes';

const core=(id:string,kind:EnergyKind,x:number,y:number,radius=23):EnergyNode=>({id,kind,x,y,radius});
const seal=(id:string,x:number,y:number,hp=1):EnergyNode=>({id,kind:'plain',x,y,hp,radius:18,goal:true});
const wall=(id:string,x:number,y:number,w:number,h:number):EnergyWall=>({id,x,y,w,h});
const line=(...coordinates:number[]):EnergyPoint[]=>{
  const points:EnergyPoint[]=[];
  for(let i=0;i<coordinates.length;i+=2){points.push({x:coordinates[i],y:coordinates[i+1]});}
  return points;
};

export const ENERGY_LEVELS:EnergyLevel[]=[
  {
    id:1,name:'爆米花糖签',subtitle:'开锅！让三簇爆米花一起绽开',theme:'popcorn-skewer',
    strokes:2,maxLinks:3,maxLength:535,hint:'从左下红芯划过中间，再到右上红芯，松手开锅。',
    nodes:[
      core('pop-a','red',140,208),core('pop-b','red',288,350),core('pop-c','red',440,508),
      seal('kernel-a1',68,227),seal('kernel-a2',140,119),seal('kernel-a3',208,165),
      seal('kernel-b1',206,375),seal('kernel-b2',323,266),seal('kernel-b3',249,436),
      seal('kernel-c1',374,558),seal('kernel-c2',500,457),seal('kernel-c3',481,590)
    ],
    solution:[line(140,208,288,350,440,508)]
  },
  {
    id:2,name:'蓝莓蝴蝶酥',subtitle:'从中间缝一针，展开两对翅膀',theme:'blueberry-butterfly',
    strokes:2,maxLinks:2,maxLength:335,hint:'顺着蝴蝶中轴划过两枚蓝芯，分流会去找两侧红芯。',
    nodes:[
      core('lower-fork','blue',300,231),core('upper-fork','blue',300,489),
      core('lower-left-wing','red',204,230),core('lower-right-wing','red',396,230),
      core('upper-left-wing','red',199,493),core('upper-right-wing','red',401,493),
      seal('wing-ll1',124,192),seal('wing-ll2',179,145),seal('wing-ll3',145,276),
      seal('wing-lr1',476,192),seal('wing-lr2',421,145),seal('wing-lr3',455,276),
      seal('wing-ul1',114,518),seal('wing-ul2',176,581),seal('wing-ul3',142,444),
      seal('wing-ur1',486,518),seal('wing-ur2',424,581),seal('wing-ur3',458,444)
    ],
    solution:[line(300,231,300,489)]
  },
  {
    id:3,name:'蜂蜜绕线盘',subtitle:'沿金线接力，把蜜送进两只糖罐',theme:'honey-loom',
    strokes:3,maxLinks:2,maxLength:300,hint:'先拨左下绕线头让黄芯接力；右下的小蜜罐需要单独点火。',
    nodes:[
      core('spool','yellow',103,202),core('turn-one','yellow',128,302),
      core('turn-two','yellow',204,370),core('turn-three','yellow',276,451),
      core('turn-four','yellow',363,511),core('jar-cap','red',449,553),
      seal('jar-a',380,610),seal('jar-b',442,636),seal('jar-c',533,564),seal('jar-d',504,493),
      core('small-spool','yellow',408,169),core('small-jar','red',501,232),
      seal('pot-a',544,163),seal('pot-b',504,322),seal('pot-c',434,291)
    ],
    walls:[wall('loom-crossbar',297,262,18,119)],
    solution:[line(98,184,103,202,128,302),line(397,154,408,169)]
  },
  {
    id:4,name:'薄荷吸糖勺',subtitle:'先把散糖收进勺里，再点红芯',theme:'mint-spoon',
    strokes:3,maxLinks:2,maxLength:260,hint:'每把勺都按绿、红的顺序划。先聚拢，爆圈才够得到外沿。',
    nodes:[
      core('lower-scoop','green',251,254),core('lower-pop','red',302,254),
      seal('lower-edge-a',133,230),seal('lower-edge-b',151,335),seal('lower-edge-c',156,173),
      seal('lower-sweet',362,209),seal('lower-dot',329,332),
      core('upper-scoop','green',367,508),core('upper-pop','red',318,508),
      seal('upper-edge-a',487,526),seal('upper-edge-b',469,427),seal('upper-edge-c',455,597),
      seal('upper-sweet',235,546),seal('upper-dot',252,446)
    ],
    solution:[line(244,252,302,254),line(373,509,318,508)]
  },
  {
    id:5,name:'紫莓压糖机',subtitle:'用紫色增幅，把厚糖片压出花纹',theme:'violet-press',
    strokes:2,maxLinks:3,maxLength:485,hint:'紫芯先入线，再串两枚红芯；双层糖片需要加厚的一击。',
    nodes:[
      core('roller','purple',115,349),core('lower-stamp','red',263,306),core('upper-stamp','red',374,472),
      seal('sugar-1',149,212,2),seal('sugar-2',285,157,2),seal('sugar-3',392,233,2),
      seal('sugar-4',158,412,2),seal('sugar-5',498,394,2),seal('sugar-6',490,560,2),
      seal('sugar-7',331,615,2),seal('sugar-8',244,547,2),
      core('return-key','yellow',459,297)
    ],
    solution:[line(115,349,263,306,374,472)]
  },
  {
    id:6,name:'彩虹调色杯',subtitle:'一颗彩虹糖，分给两种不同口味',theme:'rainbow-soda',
    strokes:3,maxLinks:2,maxLength:320,hint:'碰中间的彩虹芯，让它分别接蓝色和黄色；顶上的樱桃杯另划一笔。',
    nodes:[
      core('syrup-pump','rainbow',299,316),core('blue-straw','blue',173,306),
      core('lemon-straw','yellow',421,313),core('left-spout','red',110,222),core('left-rim','red',111,395),
      core('right-elbow','yellow',474,240),core('right-spout','red',486,154),
      seal('soda-l1',65,155),seal('soda-l2',162,157),seal('soda-l3',56,457),seal('soda-l4',159,460),
      seal('soda-r1',402,115),seal('soda-r2',546,101),seal('soda-r3',548,205),
      core('cherry-cap','red',315,559),seal('cup-rim',226,565),seal('cup-foam',326,648),seal('cup-ice',391,524)
    ],
    solution:[line(289,295,299,316),line(310,538,315,559)]
  },
  {
    id:7,name:'对折印花糖',subtitle:'只画左半边，把花纹印到右边',theme:'folded-print',
    strokes:2,maxLinks:3,maxLength:515,hint:'从左下镜芯沿左边糖印划向左上红芯。右半边会复刻你的笔迹。',
    nodes:[
      core('printing-plate','mirror',142,165),seal('left-petal',96,307),core('left-flower','red',164,478),
      seal('right-stem',458,165),seal('right-petal',504,307),core('right-flower','red',436,478),
      seal('l-bloom1',86,511),seal('l-bloom2',154,573),seal('l-bloom3',235,523),
      seal('r-bloom1',514,511),seal('r-bloom2',446,573),seal('r-bloom3',365,523)
    ],
    walls:[wall('fold',300,370,28,475)],
    solution:[line(142,165,96,307,164,478)]
  },
  {
    id:8,name:'双层跳跳糖',subtitle:'上下两炉的硬糖要分开烤',theme:'fizzy-kiln',
    strokes:3,maxLinks:2,maxLength:305,hint:'下炉用超级爆芯开厚壳；上炉先紫后红。炉板不会传递震波。',
    nodes:[
      core('fizz-burner','super',300,206),seal('fizz-1',151,222,2),seal('fizz-2',196,99,2),
      seal('fizz-3',311,61,2),seal('fizz-4',424,119,2),seal('fizz-5',444,243,2),seal('fizz-6',329,303,2),
      core('top-dial','purple',126,482),core('top-kiln','red',281,500),
      seal('top-1',179,609,2),seal('top-2',294,646,2),seal('top-3',405,576,2),
      seal('top-4',431,483,2),seal('top-5',366,390,2),seal('top-6',185,409,2)
    ],
    walls:[wall('kiln-shelf',300,345,392,29)],
    solution:[line(289,193,300,206),line(126,482,281,500)]
  },
  {
    id:9,name:'冰霜走珠盘',subtitle:'定住滚动的糖珠，再连第二笔',theme:'frost-carousel',
    strokes:3,maxLinks:2,maxLength:330,hint:'先划冰芯和上方红芯；糖珠停下时，顺着下轨把两枚红芯连起来。',
    nodes:[
      core('ice-brake','ice',119,522),core('upper-cog','red',219,552),
      seal('topflake-a',157,604),seal('topflake-b',258,631),seal('topflake-c',288,514),seal('topflake-d',193,466),
      {...core('bead-left','red',171,242),move:{axis:'y',amplitude:52,period:3.2}},
      {...core('bead-right','red',402,245),move:{axis:'y',amplitude:52,period:3.2}},
      seal('low-a',93,243),seal('low-b',119,286),seal('low-c',122,195),
      seal('low-d',452,198),seal('low-e',480,245),seal('low-f',451,292),
      core('stationary-fork','blue',477,465),core('signal','yellow',466,570)
    ],
    walls:[wall('chill-rail',307,375,315,18)],
    solution:[line(119,522,219,552),line(171,244,402,247)]
  },
  {
    id:10,name:'糖纸万花炉',subtitle:'穿糖纸、放大旋涡，让彩糖在三格炉里接力',theme:'kaleido-kettle',
    strokes:3,maxLinks:4,maxLength:600,hint:'左下红、紫、针芯穿纸到大炉。上面的彩虹接左侧黄芯，能再省一笔。',
    nodes:[
      core('pea-pop','red',126,198),core('violet-crank','purple',124,308),
      core('paper-needle','pierce',235,354),core('big-vat','super',405,361),
      seal('west-1',57,167),seal('west-2',110,107),seal('west-3',204,157),seal('west-4',191,259),
      seal('vat-1',367,223,2),seal('vat-2',510,269,2),seal('vat-3',537,387,2),
      seal('vat-4',455,485,2),seal('vat-5',347,466,2),
      core('top-splitter','rainbow',150,560),core('top-blue','blue',232,619),
      core('top-spark','yellow',84,484),core('top-pop','red',88,406),
      seal('strawberry',47,338),seal('top-a',265,676),seal('top-b',302,621),
      seal('top-c',45,447),seal('top-d',123,647),
      core('return-spout','red',179,627)
    ],
    walls:[wall('paper',292,350,22,382),wall('bent-tab',393,554,106,18)],
    solution:[line(126,198,124,308,235,354,405,361),line(141,548,150,560),line(72,475,84,484)]
  }
];

/** The only released one-stroke content in this version is the ten recipes above. */
export function getEnergyLevel(id:number):EnergyLevel|undefined {
  if(!Number.isInteger(id)||id<1||id>ENERGY_LEVELS.length){return undefined;}
  return ENERGY_LEVELS[id-1];
}

// A split tray can require two strokes even when perfectly played. Rating the recipe's
// designed route (rather than demanding a single universal stroke) keeps paid props optional.
const threeStarPar:readonly number[]=[1,1,2,2,1,2,1,2,2,2];
export function energyThreeStarStrokes(id:number):number {
  return getEnergyLevel(id)?threeStarPar[id-1]:0;
}
