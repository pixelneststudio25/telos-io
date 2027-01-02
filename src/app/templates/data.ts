import type { HabitType } from '../../domain/types'

export type Group = 'Study' | 'Faith' | 'Health' | 'Mind' | 'Work and money' | 'Home and people'
export interface TemplateHabit { name: string; type: HabitType; on: boolean; goal?: number; minutes?: number; days: number[]; items?: string[]; ritual?: 'confessions' | 'gratitude' }
export interface Template { id: string; name: string; group: Group; habits: TemplateHabit[] }

const EVERY = [0, 1, 2, 3, 4, 5, 6]
const DAYS: Record<string, number[]> = { w: [1, 2, 3, 4, 5], e: [0, 6], s: [0], t: [1, 3, 5], '2': [2, 4] }

/** "*Name~t25~w": star = on by default; t = timer minutes, c = count, l = checklist items; last part = days. */
function habit(text: string): TemplateHabit {
  const [label = '', kind = '', days = ''] = text.split('~')
  const name = label.replace('*', '')
  const type: HabitType = kind[0] === 't' ? 'timer' : kind[0] === 'c' ? 'count' : kind[0] === 'l' ? 'checklist' : 'done'
  return {
    name, type, on: label.startsWith('*'), days: DAYS[days] ?? EVERY,
    ...(type === 'timer' ? { minutes: Number(kind.slice(1)) } : {}), ...(type === 'count' ? { goal: Number(kind.slice(1)) } : {}),
    ...(type === 'checklist' ? { items: kind.slice(1).split(',') } : {}), ...(kind === 'rc' ? { ritual: 'confessions' as const } : kind === 'rg' ? { ritual: 'gratitude' as const } : {}),
  }
}
const t = (group: Group, name: string, list: string): Template => ({ id: name.toLowerCase().replace(/\W+/g, '-'), name, group, habits: list.split(';').map(habit) })

export const GROUPS: readonly Group[] = ['Study', 'Faith', 'Health', 'Mind', 'Work and money', 'Home and people']
export const TEMPLATES: readonly Template[] = [
  t('Study', 'School day', '*Pack my bag and uniform~lBooks,Uniform,Water;*Homework before screens~~w;*Recall one lesson without looking~t10~w;Write down what is due~~w;Ask one question in class~~w;Read for myself~t15;Help at home'),
  t('Study', 'Campus day', '*Choose my top three~lFirst,Second,Third;*One focused study block~t45~w;*Review today’s notes~t15~w;Attend every class~~w;Check deadlines;Note what I spent;Call or message home~~s'),
  t('Study', 'Exam season', '*Plan tonight’s topics~lTopic one,Topic two;*Focus sessions of 25 min~c2;*Recall notes from memory~t10;Attempt past questions~c10;Explain one topic aloud;Phone in another room;Start winding down on time'),
  t('Study', 'Learn a skill', '*Practise~t30;*Follow one short lesson;*Write what I learnt;Redo something I found hard;Build something small~~s;Show someone my work~~s;Plan the next session'),
  t('Study', 'Weekend reset', '*Tidy my space~t20~e;*Catch up on one weak topic~t40~e;*Plan next week~lDeadlines,Classes,One goal~s;Wash and prepare clothes~~e;Time with family or friends~~e;Do something I enjoy offline~t30~e;Look back on the week~~s'),
  t('Study', 'Holiday with purpose', '*Get up by my chosen time;*Work on one personal project~t45;*Help at home;Read~t20;Go outside~t30;Revise one subject lightly~t20;Record one thing I made or learnt'),
  t('Faith', 'Daily walk with God', '*Daily confessions~rc;*Read the Bible~t15;*Pray~t10;Gratitude journal~rg;Memorise a verse~~s;Do one act of kindness;Go to church or fellowship~~s'),
  t('Faith', 'Growing in prayer', '*Set-apart prayer time~t15;*Pray for others~lFamily,Friends,School;*Thank God for three things~c3;Write my prayer requests~~s;Pray in the Spirit~t10;Pray with someone~~s;Read one Psalm'),
  t('Health', 'Home workout', '*Warm up~t5~t;*Strength circuit~lSquats,Push-ups,Lunges,Plank~t;*Cool down and stretch~t5~t;Brisk walk~t20~2;Drink water~c6;Rest day~~s'),
  t('Health', 'Gym routine', '*Pack my gym bag~~t;*Train~t45~t;*Log what I did~~t;Warm up~t5~t;Practise good form on one move~~t;Stretch~t5~t'),
  t('Health', 'Start running', '*Walk and jog~t20~t;*Lay out my shoes and clothes~~t;*Stretch~t5~t;Easy walk~t30~2;Note how it felt~~t;Stop if something hurts'),
  t('Health', 'Start moving', '*Walk~t20;*Stretch~t5;*Drink water~c6;Play a sport or dance~t30~t;Simple strength moves~lSquats,Wall push-ups~2;Take a study movement break~c2;Rest if unwell or sore'),
  t('Health', 'Sleep and energy', '*Screens away;*In bed by my chosen time;*Get up at a steady time;Prepare for tomorrow~lClothes,Bag;Morning daylight~t10;Drink water~c6;Quiet wind-down~t10'),
  t('Mind', 'Calm mind', '*Quiet breathing~t5;*Write what is on my mind;*Time outside~t15;Talk to someone I trust~~s;Do something I enjoy~t20;Note one good thing'),
  t('Mind', 'Less phone', '*No phone for the first 30 min;*Notifications off while working;*Phone charges away from bed;Meals without a screen~c2;Check social apps at set times only;Do one offline activity~t20;Unfollow one unhelpful account~~s'),
  t('Work and money', 'Deep work', '*Pick today’s one big task~~w;*Focus block~t50~w;*Close the day with a list~lDone,Tomorrow~w;Check messages at set times~c3~w;Take a movement break~c3~w;Clear my desk~~w'),
  t('Work and money', 'Money discipline', '*Record what I spent;*Check before buying extras;*Review my budget~lSpent,Saved,Next~s;Put something into savings~~s;Cook or pack food~~w;Plan next week’s spending~~s'),
  t('Work and money', 'Grow a side business', '*One task that brings in customers;*Reply to enquiries;*Record sales and costs;Make or improve the product~t45;Post one update~~t;Review the week~lSales,Costs,One change~s'),
  t('Work and money', 'Job search', '*Apply with care~c2~w;*Improve a skill~t30;*Track applications~~w;Contact one person~~w;Practise interview answers~t15~t;Take a real break~t30'),
  t('Home and people', 'Home in order', '*Make the bed;*Ten-minute tidy~t10;*Clear the kitchen;Laundry~~s;Plan meals~lBreakfast,Lunch,Dinner~s;Clean one area~t20~s'),
  t('Home and people', 'People I love', '*Check on someone;*Screen-free time together~t20;*Say one thank you;Call family~~s;Plan time with a friend~~s;Remember birthdays and dates~~s'),
]
