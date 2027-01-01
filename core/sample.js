(function(){
  'use strict';
  const {add,diff,monday,month,today,defaultRules}=globalThis.PhiDate;

  // Extra examples for the visible week. The existing dates and IDs are
  // assigned first. Keep the anchor day's eight rows exactly where they are.
  const weekPlan=[
    [['列出本周要核对的图表','p1','blue','manual',35,'08:30','09:15'],
     ['把课程讲义按主题归档','p2','purple','mix',20]],
    [['读书会 · 比较两篇综述','p1','purple','manual',55,'13:00','14:00'],
     ['给作品页补上图片说明','p3','mint','mix',25]],
    [['统计练习 · 复核置信区间','p2','blue','manual',50,'15:00','16:00'],
     ['给小组录音生成文字稿','p3','none','ai',0]],
    [['对照原文核查图 2 的单位','p1','pink','manual',25,'09:00','09:30'],
     ['试讲课程报告','p2','purple','manual',40]],
    [['补齐阅读笔记里的页码','p1','blue','mix',30,'14:30','15:15'],
     ['检查网站的手机排版','p3','mint','manual',20]],
    [['去图书馆还书','p4','orange','manual',20,'14:00','14:30'],
     ['重做上次答错的两道题','p2','blue','manual',35]],
    [['排好下周的阅读顺序','p1','mint','manual',15],
     ['河边散步','p4','orange','manual',40,'16:30','17:15']]
  ];

  // Daily counts from Monday to Sunday. Vary study weeks and quieter weeks
  // independently of month length. A zero leaves room for a genuinely empty day.
  const weekSizes=[
    [3,2,3,2,2,1,0], [2,1,2,1,2,0,1], [3,3,2,3,2,1,1], [2,2,3,1,2,1,0],
    [1,2,2,2,1,1,0], [2,1,3,2,1,0,1], [2,3,2,1,1,1,0], [1,2,2,2,2,0,1],
    [3,3,3,2,3,1,1], [2,3,3,3,2,1,0], [3,2,3,3,3,2,1], [3,2,2,3,2,1,0],
    [2,2,2,1,3,2,0], [1,2,3,2,2,0,1], [2,2,3,3,1,1,1], [2,3,2,2,1,1,0]
  ];
  const activities=[
    ['p1','blue',[
      ['标出论文的主要假设',45],['为文献条目生成关键词',0],['读方法部分，画出分组示意图',75],
      ['对照图注核查样本量',35],['整理读书会分歧',25],['检查文献表里的重复条目',20],
      ['把组会问题写进研究日志',30],['补读文章的附录',55],['汇总本周的阅读卡片',40],
      ['为下次讨论挑选两张图',25],['重画结果示意图',70],['核对引文和原文页码',30]
    ]],
    ['p2','purple',[
      ['复习抽样分布',50],['整理课堂例题',35],['小组互评 · 课程报告',60],
      ['把课堂录音转成文字',0],['核对练习题的计算步骤',45],['给助教整理答疑问题',20],
      ['预习下一讲的案例',55],['用讲义复盘上次测验',40],['更新小组展示提纲',35],
      ['听讲座，记下延伸阅读',80],['练习解释回归图',30]
    ]],
    ['p3','mint',[
      ['给作品页选封面图',30],['检查中英文页面链接',20],['更新项目日志',25],
      ['比较两个版本的导航栏',45],['压缩作品集图片',15],['整理草稿目录',20],
      ['试读离线备份',15],['修改首页简介',45],['用平板检查图文间距',35]
    ]],
    ['p4','orange',[
      ['沿河步行',40],['整理一周的收据',15],['肩背拉伸',20],['去图书馆取预约书',25],
      ['骑车去公园',50],['准备两天的午餐',45],['清理书桌',15],['散步去买菜',30]
    ]]
  ];
  const slots=[['08:30','09:15'],['13:00','14:00'],['16:00','17:00']];

  // Called only while constructing a fresh example library. No existing
  // library, external calendar, storage or wall clock enters the series.
  function addSeries(date,tasks,addOn){
    const start=monday(date),first=month(date.slice(0,7)+'-01',-8);
    const existing=new Map();
    for(const t of tasks)existing.set(t.date,(existing.get(t.date)||0)+1);
    for(const [i,plan] of weekPlan.entries()){
      const day=add(start,i);
      if(day===date)continue;
      const room=4-(existing.get(day)||0);
      for(const [title,project,color,mode,minutes,from='',to=''] of plan.slice(0,room)){
        const fields={mode,start:from,end:to};
        if(day<date)Object.assign(fields,{done:true,workLog:{[day]:minutes}});
        addOn(day,title,project,color,fields);
      }
    }

    const nextActivity=activities.map(()=>0);
    for(let day=first;day<start;day=add(day,1)){
      const age=diff(start,day),weeksAgo=Math.ceil(age/7),weekday=weeksAgo*7-age;
      const target=weekSizes[(weeksAgo-1)%weekSizes.length][weekday];
      let count=existing.get(day)||0;
      const next=add(day,1);
      // Split work across the actual days. The task belongs to the original
      // plan, but completion can fall in another week, month or year.
      const monthEnd=next.endsWith('-01');
      if(next<start&&(monthEnd||(weekday===6&&weeksAgo%5===2))){
        addOn(day,monthEnd?'核查月报图表与引文':'整理周末的阅读批注','p1','pink',{
          done:true,mode:'mix',completedOn:next,workLog:{[day]:35,[next]:15}
        });
        count++;
      }
      for(let i=count;i<target;i++){
        const group=(weeksAgo+weekday*3+i)%activities.length;
        const [project,color,choices]=activities[group];
        const [title,minutes]=choices[nextActivity[group]++%choices.length];
        const pending=i===target-1&&(weeksAgo<=10||weeksAgo%4===0)&&
          (weekday===weeksAgo%5||(weekday===2&&weeksAgo%3===0));
        const mode=minutes===0?'ai':project!=='p4'&&(age+i)%3===0?'mix':'manual';
        const fields={mode,done:!pending};
        if(minutes&&i===count&&(age+weeksAgo)%3!==0){
          [fields.start,fields.end]=slots[(weeksAgo+weekday)%slots.length];
        }
        // An explicit zero and an unrecorded duration are different examples.
        if(pending&&minutes>=35&&weeksAgo%2===0){
          fields.workLog={[day]:15};
        }else if(!pending&&(minutes===0||(age+i)%4!==0)){
          fields.workLog={[day]:minutes};
        }
        addOn(day,title,project,color,fields);
      }
    }
  }

  function create(date=today(),blank=false) {
    const initial = {
      version:1, tasks:[], projects:[], refs:[], daily:{}, weekly:{},
      rules:blank?PhiDate.emptyRules():defaultRules(date),
      settings:blank?{createdOn:date,sample:false}:{counterNames:['倒计时 A','倒计时 B','累计天数'],createdOn:date,sample:true}
    };
    if(blank) return initial;
    const {tasks,projects,refs,daily,weekly}=initial;
    [
      ['p1','科研计划','blue','按周推进阅读、讨论和研究记录。'],
      ['p2','课程学习','purple','整理课程材料、作业与考试日期。'],
      ['p3','个人项目','mint','探索新工具，记录每个阶段的进度。'],
      ['p4','生活与运动','orange','日常安排、跑步与恢复。'],
    ].forEach(([id,name,color,description])=>projects.push({id,name,color,description}));
    let serial=0;
    const addOn=(day,title,project,color,fields={})=>{
      tasks.push({id:`demo${++serial}`,title,date:day,start:'',end:'',due:'',project,color,urgency:0,done:false,follow:false,followDate:'',mode:'',note:'',...(fields.done?{completedOn:day}:{}),...fields});
    };
    const addTask=(delta,...args)=>addOn(add(date,delta),...args);
    addTask(0,'研究组 · 每周例会','p1','purple',{start:'09:30',end:'10:30',done:true,mode:'manual',workLog:{[date]:55},note:'记录两条可以在下次讨论时继续的问题。'});
    addTask(0,'课程项目讨论','p2','purple',{start:'14:00',end:'15:15',note:'带上最新的提纲，确认展示顺序。'});
    addTask(0,'整理下一阶段的研究计划','p1','blue',{urgency:2,mode:'mix',due:add(date,1)+'T17:00',note:'先列出本周能独立完成的工作，再讨论需要协作的部分。'});
    addTask(0,'发出提纲，等待反馈','p3','pink',{done:true,follow:true,followDate:add(date,2),mode:'mix',urgency:1,note:'已发送第一稿。如没有新回复，复核开放问题。'});
    addTask(0,'阅读文献，补充实验笔记','p1','mint',{mode:'ai'});
    addTask(0,'更新个人网站作品页','p3','blue',{mode:'mix'});
    addTask(0,'傍晚慢跑 5 km','p4','orange',{mode:'manual'});
    addTask(0,'备份本周文件','p3','none');
    addTask(-1,'预约下周的讨论室','p2','purple',{done:true,follow:true,followDate:date,mode:'manual'});
    addTask(-4,'核对参考资料清单','p1','blue',{done:true,follow:true,mode:'ai'});
    addTask(1,'小组阅读与交流','p1','purple',{start:'10:00',end:'11:00'});
    addTask(1,'核对演示材料 A/B 两个版本','p3','pink',{urgency:1,mode:'mix'});
    addTask(2,'完成综合练习','p2','blue',{due:add(date,2)+'T23:59',urgency:3});
    addTask(3,'整理月度清单','p4','orange');
    const list=[
      ['汇总阅读笔记','p2','blue',25],['更新待办与项目进度','p3','mint',20],['摘录论文要点','p1','pink',40],
      ['整理购物清单','p4','orange',15],['核对课程安排','p2','purple',10],['户外慢跑','p4','mint',35],
      ['整理实验记录','p1','blue',50],['准备讨论提纲','p1','pink',30],['备份资料库','p3','none',15]
    ];
    for(let i=-25;i<=18;i++){
      if(i===0 || i===2 || i===3 || i%9===0) continue;
      const [title,p,c,minutes]=list[(i+27)%9];
      addTask(i,title,p,c,{done:i<0,mode:i%3===0?'mix':'manual',...(i%4===0?{start:'11:00',end:'12:00'}:{}),
        ...(i<0&&i%3!==0?{workLog:{[add(date,i)]:minutes}}:{})});
      if(i<0) daily[add(date,i)]={wake:`0${7+Math.abs(i)%2}:${i%2?'30':'15'}`,run:i%3===0||title==='户外慢跑'?'yes':'no',rating:i%5===0?3:4,extra:false,recovery:i%7===0,note:''};
    }
    daily[date]={wake:'07:30',run:'',rating:0,extra:false,recovery:false,note:''};
    addSeries(date,tasks,addOn);
    [
      [0,false,'例会后记下了两个问题。等提纲反馈时，先把研究计划拆成能独立完成和需要协作的两部分。'],
      [5,true,'把上周尚未结束的事项放在跟进里。'],
      [4,false,'读论文时先画分组图，回头看结果就容易多了。下次读书会也带上这张图。'],
      [3,false,'几次讨论挤在同一天下午，没来得及整理笔记。下周每次会后留十五分钟。'],
      [4,false,'把课程报告讲给同学听了一遍，才发现第二张图缺少单位。已经补上。'],
      [0,false,'周末试了一次离线备份，打开后还要检查图里的小字。']
    ].forEach(([rating,extra,note],i)=>{weekly[add(monday(date),-7*i)]={rating,extra,note};});
    const sampleRefs=[
      ['课程资料','课程时间与考核安排','周二、周四 · 14:00–15:15\n\n阅读笔记按周归档。考试和作业截止时间单独放入日历。',true],
      ['长期目标','年度目标与里程碑','一月 · 整理今年的长期目标\n三月 · 第一次阶段回顾\n六月 · 半年总结\n十二月 · 年度回顾',true],
      ['常用清单','月末备份清单','□ 核对所有待跟进事项\n□ 导出本月离线阅读版\n□ 创建完整的加密备份\n□ 在另一设备试读',false],
      ['运动','跑步与恢复','记下起床时间和当天是否跑步。恢复日仍然可以安排课程和工作，不需要补填评分。',false],
      ['常用清单','出行随身清单','交通信息、钥匙、充电线、水杯、耳机。',false],
      ['随手记','日程标记约定','√　完全由 AI 辅助\n√/　人机协作\n/　人工完成\n↩︎　需要继续跟进\n\n勾选只代表本次已完成。标题里的日期、数字和斜杠原样保留。',true]
    ];
    sampleRefs.forEach(([category,title,body,starred],i)=>refs.push({id:`r${i+1}`,category,title,body,starred,updated:add(date,-i)}));
    // The calendar begins on a Tuesday and may end midweek. Clip the
    // example tail, while preserving a boundary week's Monday review key.
    if(date<'1902-01-01'||date>'2199-11-01'){
      const visible=d=>d>='1901-01-01'&&d<='2199-12-31';
      initial.tasks=tasks.filter(t=>visible(t.date));
      for(const task of initial.tasks){
        if(task.due&&!visible(task.due.slice(0,10)))task.due='';
        if(task.followDate&&!visible(task.followDate))task.followDate='';
      }
      for(const d of Object.keys(daily))if(!visible(d))delete daily[d];
      for(const d of Object.keys(weekly))if(!visible(d)&&d!=='1900-12-31')delete weekly[d];
      for(const r of refs)if(!visible(r.updated))r.updated=date;
    }
    return initial;
  }
  // Explicitly requested, ephemeral examples only. This function never receives
  // a paired snapshot and the example attachment uses only the in-memory store.
  async function showcase(){
    const day=today(), after=n=>add(day,n), data=create(day);
    data.categories={
      exchange:{name:'讨论',defaults:{mode:'manual'}},
      focus:{name:'专注工作',defaults:{mode:'mix'}},
      reading:{name:'阅读',defaults:{project:'p1',mode:'manual'}},
      outside:{name:'运动',defaults:{mode:'manual'}}
    };
    for(const t of data.tasks){
      const category=/例会|讨论|读书会|交流|等[待]?反馈/.test(t.title)?'exchange':
        /读|文献|论文|讲义|综述/.test(t.title)?'reading':
        /步行|慢跑|散步|拉伸|骑车/.test(t.title)?'outside':
        /整理|复习|核对|预习|练习|检查|更新|报告/.test(t.title)?'focus':'';
      if(category)t.category=category;
    }
    data.templates={
      note:{name:'阅读笔记',title:'阅读并整理笔记',category:'reading',project:'p1',mode:'manual',favorite:true,
        note:'写下一条结论和一个尚待核对的问题。'},
      recap:{name:'会后整理',title:'整理讨论纪要',category:'focus',mode:'mix',favorite:true},
      run:{name:'午后慢跑',title:'慢跑',mode:'manual',category:'outside',project:'p4',start:'16:30',end:'17:00'}
    };
    Object.assign(data.projects[0],{
      status:'active',goal:'围绕一个问题完成阅读、交流和小组汇报。',startDate:after(-21),endDate:after(21),
      stages:{
        reading:{name:'选题与阅读',from:after(-21),to:after(-8),n:1},
        discuss:{name:'组内讨论',from:after(-7),to:after(6),n:1,note:'每周核对两篇阅读记录。'},
        report:{name:'汇报与复盘',from:after(7),to:after(21),n:1}
      },
      milestones:{
        choice:{title:'确定选题',date:after(-12),done:true},
        outline:{title:'完成汇报提纲',date:after(4),done:false},
        talks:{title:'读书会展示',date:after(14),done:false}
      },defaults:{mode:'manual',category:'reading'}
    });
    PhiFollow3.apply(data.tasks[3],{date:day,action:'schedule',next:after(2),note:'第一版提纲已送出，等同伴核对图表。'});
    const rule={kind:'weekly',interval:1,start:after(1),end:after(49),monthly:'clamp',weekdays:[1,4],skip:{},
      template:{title:'回看本周阅读卡片',start:'16:00',end:'16:30',mode:'manual',color:'mint',category:'reading',
        project:'p1',note:'补充还需要查证的出处。',urgency:0,dueTime:''}};
    PhiRepeat.apply(data,PhiRepeat.plan(data,'reading-week',rule));
    Object.assign(data.refs[2],{
      project:'p3',tasks:['demo8'],tags:['归档','每月'],starred:true,
      body:'# 月末检查\n核对遗漏的跟进事项，再导出本月的可阅读版本。\n\n# 备份抽查\n重新打开备份，核对文件名和一项跨月任务。',
      checklist:{
        verify:{text:'核对本月跟进记录',done:true,order:0},
        export:{text:'导出月度阅读版',done:false,order:1},
        backup:{text:'备份本周文件',done:false,order:2,task:'demo8'}
      }
    });
    Object.assign(data.refs[1],{project:'p1',tasks:['demo1','demo3'],tags:['阅读','讨论']});
    const {kind,start,end,key,label}=PhiReflection.period(data,'month',month(day,-1));
    data.reflections={[key]:{kind,start,end,label,note:'固定在例会后整理纪要，减少了遗漏。',goals:'把时间留给完整的阅读和讨论。'}};
    const file=new File(['读书会 · 虚构示例\n\n1. 为重点图表注明数据来源。\n2. 下次交流前，每人准备一个待核对的问题。'],
      '例会纪要示例.txt',{type:'text/plain'});
    const {meta}=await PhiFiles.prepare(file,data,new AbortController().signal,{memory:true});
    meta.links={'projects:p1':true,'tasks:demo1':true,'refs:r2':true};
    data.files={[meta.id]:meta};
    return data;
  }
  globalThis.PhiSample={create,showcase};
})();
