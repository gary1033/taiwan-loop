// A date-free, editable example. Always create a new object so editing and
// reopening the example never changes its starting point or the local plan.
export function foodWeek(){
  return {
    start:0,end:-1,from:'p0',mode:'car',dir:1,date:'',
    days:[
      // 宜蘭南方澳吃海鮮，晚上住花蓮新城附近。
      {mode:'car',via:['p1','p2','fa15011300h_020113'],to:'r新城',stay:'h002376',
        meals:{fa15011300h_020113:2}},
      // 七星潭、松園別館及公正包子，沿海岸到長濱。
      {mode:'car',via:['p3','a376550000a_000012','fa55000000a_004025','p5','p6'],to:'aa15010100h_000162',stay:'h034635',
        meals:{fa55000000a_004025:2}},
      // 台東市的米苔目與豆花。
      {mode:'car',via:['p7','fn5392524822','fn5392692524','p8'],to:'r金崙',stay:'h038077',
        meals:{fn5392524822:2,fn5392692524:3}},
      // 東港生魚片、高雄鹽埕牛肉麵。
      {mode:'car',via:['p9','p10','p11','fn7635124585','fn3092600606'],to:'p12',stay:'h022675',
        meals:{fn7635124585:2,fn3092600606:4}},
      // 台南牛肉湯，逛完檜意森活村再吃嘉義火雞肉飯。
      {mode:'car',via:['f395000000a_006505','p13','p14','fn6255317182'],to:'r嘉義',stay:'h028196',
        meals:{f395000000a_006505:2,fn6255317182:4}},
      // 北斗肉圓、台中珍珠奶茶。
      {mode:'car',via:['fn3358926593','p15','f387000000a_000371','p16','p17'],to:'r三義',stay:'h006789',
        meals:{fn3358926593:2,f387000000a_000371:3}},
      // 新竹鴨香飯，回台北前到大溪帶豆干。
      {mode:'car',via:['f376580000a_000126','p18','p19','fa55000000a_002779'],to:'p0',
        meals:{f376580000a_000126:2,fa55000000a_002779:3}}
    ]
  }
}
