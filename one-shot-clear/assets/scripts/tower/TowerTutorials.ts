// The nine workshops teach one real choice each. These are hints, never win predicates.
import type {Prop} from '../model/GameSession';

export interface TowerTutorial {
  readonly stage:number;
  readonly prop:Prop;
  readonly title:string;
  readonly hint:string;
  readonly objective:string;
  /** Positive aim marks only: never highlight something the accompanying copy says to avoid. */
  readonly targetIds:readonly string[];
  readonly avoidIds?:readonly string[];
}

const workshops:readonly TowerTutorial[]=[
  {stage:2,prop:'split',title:'一球分两路',hint:'开分裂球，瞄门边橙芯和上层玻璃柱之间。',
    objective:'看三颗球散开，观察哪一颗先让花架失去支撑。',
    targetIds:['t2-door-switch','t2-glass-l']},
  {stage:3,prop:'aim',title:'球会落在哪儿？',hint:'开长瞄准，把弧线对到近岸桥墩的橙芯上。',
    objective:'对比高、低两条弹道的落点；别把短粗的桥基当作桥墩。',
    targetIds:['t3-west-pier'],avoidIds:['t3-near-bank','t3-central-pier']},
  {stage:4,prop:'pierce',title:'穿进布丁的夹心',hint:'从左边的木块斜穿进去，去够里层的玻璃。',
    objective:'让同一颗球穿过薄木或玻璃，再碰到里面一层；避开硬底座。',
    targetIds:['t4-r1c1','t4-r2c2'],avoidIds:['t4-platter']},
  {stage:5,prop:'undo',title:'这一球可以重来',hint:'先打跷板左脚；若角度不理想，等球停稳后撤回。',
    objective:'回到发射前的跷板再瞄一次，给最右边的收件格留一球。',
    targetIds:['t5-switch-l']},
  {stage:6,prop:'freeze',title:'慢看冰棒倒下',hint:'先冻结，再打第二支冰棒的上半截，不要打冰场。',
    objective:'冰件短时更脆，支架倒得更慢；看下一根是被球击中还是被碰倒。',
    targetIds:['t6-stick1','t6-cream1'],avoidIds:['t6-ice-rink']},
  {stage:7,prop:'magnet',title:'把铁抽屉拉歪',hint:'让磁球擦过大柜的铁抽屉，别直接打固定底脚。',
    objective:'让活动铁件被吸向球路，带动上面的柜身；观察固定底脚不动。',
    targetIds:['t7-drawer0','t7-iron-spine'],avoidIds:['t7-safe-feet']},
  {stage:8,prop:'power',title:'越墙砸奖品柜',hint:'启动强化球，越过中间铁墙，砸后面奖品柜的窗柱。',
    objective:'把更重的一击送到承重柱上；撞上铁墙仍然不能穿过去。',
    targetIds:['t8-cabinet-l','t8-lever'],avoidIds:['t8-shield','t8-bank-pad']},
  {stage:9,prop:'chain',title:'给两只钟接个力',hint:'先碰近钟脚的橙芯，让震波去够中继铃的橙芯。',
    objective:'对比直接砸钟面和点燃相邻橙芯，看震波能传多远。',
    targetIds:['t9-left-chime','t9-relay-charge']},
  {stage:10,prop:'ammo',title:'留一球给尾车',hint:'补一颗球，先掀近车；看哪节没倒，再决定补射。',
    objective:'三节车各自承重，自己分配额外一球，不自动清除余下的星章。',
    targetIds:['t10-nose','t10-stage-l','t10-radio-upper-r']}
];

/** One optional, free-per-attempt introduction in each of workshops 2–10. */
export function getTowerTutorial(stage:number):TowerTutorial|undefined {
  if(!Number.isInteger(stage)||stage<2||stage>10){return undefined;}
  return workshops[stage-2];
}

/** Unlocked by the highest workshop reached. Return a fresh list so UI selection cannot mutate the schedule. */
export function unlockedTowerProps(stage:number):Prop[] {
  if(!Number.isInteger(stage)||stage<2){return [];}
  return workshops.filter(workshop=>workshop.stage<=stage).map(workshop=>workshop.prop);
}
