// A date-free, editable example. Always create a new object so editing and
// reopening the example never changes its starting point or the local plan.
const hm=(hour,minute=0)=>hour*60+minute
export function foodFive(){
  return {
    start:0,end:-1,from:'p0',mode:'car',dir:1,date:'',
    days:[
      // 南方澳海鮮、七星潭、花蓮包子及夜市。
      {mode:'car',via:['p1','p2','fa15011300h_020113','p3','fa55000000a_004025'],to:'p4',stay:'h003807',
        meals:{fa15011300h_020113:2,fa55000000a_004025:4},clock:{start:hm(8,20)},
        times:{p1:{minutes:100},p2:{minutes:40},fa15011300h_020113:{at:hm(12,30),minutes:75},
          p3:{minutes:60},fa55000000a_004025:{at:hm(17),minutes:45},p4:{minutes:60}}},
      // 三仙台、成功鎮海產，再到台東市吃米苔目。
      {mode:'car',via:['p5','p6','p7','fn4454436491','a376540000a_000454','fn5392524822'],to:'p8',stay:'h038258',
        meals:{fn4454436491:2,fn5392524822:4},clock:{start:hm(7,45)},
        times:{p5:{minutes:30},p6:{minutes:65},p7:{minutes:45},fn4454436491:{at:hm(12,30),minutes:70},
          a376540000a_000454:{minutes:100},fn5392524822:{at:hm(17),minutes:50},p8:{minutes:45}}},
      // 東港魚市、駁二與鹽埕牛肉麵。
      {mode:'car',via:['p9','p10','p11','fn7635124585','p12','fn3092600606'],to:'a397000000a_001053',stay:'h022675',
        meals:{fn7635124585:2,fn3092600606:4},clock:{start:hm(7,50)},
        times:{p9:{minutes:35},p10:{minutes:30},p11:{minutes:35},fn7635124585:{at:hm(12,30),minutes:70},
          p12:{minutes:150},fn3092600606:{at:hm(17,30),minutes:50},a397000000a_001053:{minutes:20}}},
      // 嘉義火雞肉飯、鹿港老街，傍晚在台中用餐。
      {mode:'car',via:['p13','fn6255317182','p14','p15','f387000000a_000371'],to:'p16',stay:'h000831',
        meals:{fn6255317182:2,f387000000a_000371:4},clock:{start:hm(7,50)},
        times:{p13:{minutes:90},fn6255317182:{at:hm(12),minutes:55},p14:{minutes:70},p15:{minutes:70},
          f387000000a_000371:{at:hm(17,20),minutes:60},p16:{minutes:30}}},
      // 新竹鴨香飯、大溪老街和豆干。
      {mode:'car',via:['p17','p18','f376580000a_000126','p19','fa55000000a_002779'],to:'p0',
        meals:{f376580000a_000126:2,fa55000000a_002779:3},clock:{start:hm(8,15)},
        times:{p17:{minutes:55},p18:{minutes:40},f376580000a_000126:{at:hm(12),minutes:60},
          p19:{minutes:60},fa55000000a_002779:{at:hm(15,15),minutes:25}}}
    ]
  }
}

export function foodWeek(){
  return {
    start:0,end:-1,from:'p0',mode:'car',dir:1,date:'',
    days:[
      // 宜蘭南方澳吃海鮮，晚上住花蓮新城附近。
      {mode:'car',via:['p1','p2','fa15011300h_020113'],to:'r新城',stay:'h002376',
        meals:{fa15011300h_020113:2},clock:{start:hm(8,30)},
        times:{p1:{minutes:90},p2:{minutes:45},fa15011300h_020113:{at:hm(12,30),minutes:75}}},
      // 七星潭、松園別館及公正包子，沿海岸到長濱。
      {mode:'car',via:['p3','a376550000a_000012','fa55000000a_004025','p5','p6'],to:'aa15010100h_000162',stay:'h034635',
        meals:{fa55000000a_004025:2},clock:{start:hm(8,30)},
        times:{p3:{minutes:45},a376550000a_000012:{minutes:75},fa55000000a_004025:{at:hm(11,30),minutes:45},
          p5:{minutes:30},p6:{minutes:90},aa15010100h_000162:{minutes:30}}},
      // 台東市的米苔目與豆花。
      {mode:'car',via:['p7','fn5392524822','fn5392692524','p8'],to:'r金崙',stay:'h038077',
        meals:{fn5392524822:2,fn5392692524:3},clock:{start:hm(9)},
        times:{p7:{minutes:75},fn5392524822:{at:hm(12,15),minutes:45},fn5392692524:{at:hm(13,15),minutes:30},p8:{minutes:75}}},
      // 東港生魚片、高雄鹽埕牛肉麵。
      {mode:'car',via:['p9','p10','p11','fn7635124585','p12','fn3092600606'],to:'a397000000a_001053',stay:'h022675',
        meals:{fn7635124585:2,fn3092600606:4},clock:{start:hm(8,45)},
        times:{p9:{minutes:30},p10:{minutes:30},p11:{minutes:30},fn7635124585:{at:hm(12,30),minutes:75},
          p12:{minutes:150},fn3092600606:{at:hm(17,30),minutes:50},a397000000a_001053:{minutes:20}}},
      // 台南牛肉湯，逛完檜意森活村再吃嘉義火雞肉飯。
      {mode:'car',via:['f395000000a_006505','p13','p14','fn6255317182'],to:'r嘉義',stay:'h028196',
        meals:{f395000000a_006505:2,fn6255317182:4},clock:{start:hm(9,45)},
        times:{f395000000a_006505:{at:hm(11)},p13:{minutes:120},p14:{minutes:105},fn6255317182:{at:hm(17,30),minutes:45}}},
      // 北斗肉圓、台中珍珠奶茶。
      {mode:'car',via:['fn3358926593','p15','f387000000a_000371','p16','p17'],to:'r三義',stay:'h006789',
        meals:{fn3358926593:2,f387000000a_000371:3},clock:{start:hm(10,15)},
        times:{fn3358926593:{at:hm(11,15),minutes:45},p15:{minutes:75},f387000000a_000371:{at:hm(15),minutes:45}}},
      // 新竹鴨香飯，回台北前到大溪帶豆干。
      {mode:'car',via:['f376580000a_000126','p18','p19','fa55000000a_002779'],to:'p0',
        meals:{f376580000a_000126:2,fa55000000a_002779:3},clock:{start:hm(9,45)},
        times:{f376580000a_000126:{at:hm(11,15)},p18:{minutes:45},fa55000000a_002779:{at:hm(15,15),minutes:30}}}
    ]
  }
}
