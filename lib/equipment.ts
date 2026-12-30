// The lexicon supplies search phrases, not products, specifications or price evidence.
// A broad category can retrieve subcategories. A specific query must still match
// every requested attribute on the seller's own title and selected option.
import {privateQuery} from './live.ts'
import {nonDeviceIntent} from './query-intent.ts'

type Group={name:string;aliases:string[];parents:string[]}
function group(name:string,aliases='',parents=''):Group{
 return {name,aliases:[name,...aliases.split('|').filter(Boolean)],parents:parents.split('|').filter(Boolean)}
}
// Keep devices and separately sold accessories as different product types.
// Parent labels affect broad matching only, never seller model verification.
const expanded=[
 group('웹캠','웹카메라|화상카메라|webcam|web camera','PC주변기기|카메라|전자기기'),
 group('액션캠','액션카메라|action camera|action cam','카메라|전자기기'),
 group('캠코더','camcorder','카메라|전자기기'),group('짐벌','gimbal','전자기기'),
 group('쌍안경','binoculars'),group('드론','drone'),
 group('USB허브','USB hub|유에스비허브','PC주변기기|전자기기'),
 group('도킹스테이션','docking station','PC주변기기|전자기기'),
 group('스캐너','scanner','PC주변기기|전자기기'),group('복사기','photocopier','전자기기'),
 group('PC주변기기','컴퓨터주변기기|computer peripherals','전자기기'),
 group('하드디스크','내장하드|hard disk|hard drive|HDD','저장장치|전자기기'),
 group('SSD','solid state drive','저장장치|전자기기'),
 group('외장SSD','external SSD|포터블SSD|portable ssd','SSD|저장장치|전자기기'),
 group('USB메모리','usb flash drive|usb drive|usb스틱','저장장치|전자기기'),
 group('메모리카드','memory card','저장장치|전자기기'),
 group('마이크로SD','마이크로SD카드|microSD|micro SD card','메모리카드|저장장치|전자기기'),
 group('SD카드','SD card','메모리카드|저장장치|전자기기'),
 group('저장장치','storage devices','전자기기'),
 group('그래픽카드','그래픽보드|graphics card|video card|GPU','PC부품|전자기기'),
 group('메인보드','마더보드|motherboard','PC부품|전자기기'),
 group('PC부품','컴퓨터부품|computer components','전자기기'),
 group('모뎀','modem','전자기기'),group('랜카드','network card','전자기기'),
 group('보조배터리','보조밧데리|power bank|portable charger','전자기기'),
 group('충전기','charger','전자기기'),group('멀티탭','멀티콘센트|power strip','전자기기'),
 group('스마트밴드','smart band|fitness tracker','전자기기'),group('스마트안경','스마트글래스|smart glasses','전자기기'),
 group('디지털시계','전자시계|digital clock','전자기기'),group('전화기','다이얼전화기|유선전화기|무선전화기|landline phone','전자기기'),
 group('무전기','walkie talkie','전자기기'),group('블랙박스','dash cam|차량용블랙박스','전자기기'),
 group('내비게이션','네비게이션|GPS navigator','전자기기'),group('전동킥보드','electric kick scooter'),group('전동스쿠터','electric scooter'),
 group('보이스레코더','녹음기|voice recorder|audio recorder','음향기기|전자기기'),
 group('홈시어터','홈씨어터|home theater|home theatre','음향기기|전자기기'),
 group('오디오인터페이스','오인페|audio interface','음향기기|전자기기'),
 group('백색소음기','화이트노이즈머신|white noise machine','음향기기|전자기기'),
 group('CD플레이어','시디플레이어|CD player','음향기기|전자기기'),
 group('카세트플레이어','cassette player','음향기기|전자기기'),group('MP3플레이어','휴대용음악플레이어|MP3 player','음향기기|전자기기'),
 group('음향기기','오디오기기|audio equipment','전자기기'),
 group('보풀제거기','fabric shaver|lint remover','생활가전'),group('칫솔살균기','칫솔소독기|toothbrush sterilizer','생활가전'),
 group('구강세정기','물치실|water flosser|oral irrigator','생활가전'),group('비데','bidet','생활가전'),
 group('비디오폰','비디오도어폰|video intercom','생활가전'),group('초인종','차임벨|doorbell','생활가전'),
 group('도어락','도어록|door lock|smart lock','생활가전'),group('라디에이터','radiator','생활가전|난방기'),
 group('전기장판','전기매트|전기요|heated mat','생활가전|난방기'),group('에어건','무선에어건|전동에어건|electric air duster','생활가전'),
 group('스탠드조명','탁상스탠드|책상스탠드|데스크램프|desk lamp|table lamp','생활가전'),
 group('가스레인지','가스렌지|gas range|gas stove','주방가전'),group('식품건조기','과일건조기|야채건조기|food dehydrator','주방가전'),
 group('슬로우쿠커','슬로쿠커|slow cooker','주방가전'),group('에그찜기','계란찜기|달걀찜기|egg cooker','주방가전'),
 group('전기그릴','전기구이판|electric grill','주방가전'),group('제빵기','빵제조기|bread maker|bread machine','주방가전'),
 group('착즙기','juicer','주방가전'),group('주방저울','전자저울|kitchen scale','주방가전'),
 group('전동드릴','충전드릴|무선드릴|해머드릴|전기드릴|electric drill|cordless drill|power drill','전동공구'),
 group('전동드라이버','전동나사드라이버|충전드라이버|electric screwdriver','전동공구'),
 group('임팩트렌치','임팩렌치|impact wrench','전동공구'),group('임팩트드라이버','임팩드라이버|impact driver','전동공구'),
 group('전기톱','전동톱|체인톱|전기체인톱|chainsaw|electric saw','전동공구'),
 group('잔디깎이','잔디깍기|잔디깎는기계|lawn mower','전동공구'),
 group('오실로스코프','oscilloscope'),group('공구세트','공구셋트|tool kit|tool set'),group('전동공구','power tools|전기공구'),
 group('플레이스테이션','플스|PlayStation','게임기|전자기기'),group('닌텐도스위치','Nintendo Switch','게임기|전자기기'),
 group('엑스박스','Xbox','게임기|전자기기'),group('스팀덱','Steam Deck','게임기|전자기기'),
 group('VR헤드셋','VR기기|VR headset','게임기|전자기기')
]
const categories=[
 group('안마의자','마사지의자|안마체어|마사지체어|massage chair|안마쇼파|안마소파','건강기구|생활가전|안마기'),
 group('안마기','마사지기|마사지건|안마건|massager','건강기구'),
 group('김치냉장고','김치냉장기|kimchi refrigerator','냉장고|주방가전'),
 group('냉장고','냉장기|refrigerator|fridge','주방가전'),
 group('냉동고','freezer','주방가전'),
 group('세탁기','통돌이|washing machine|washer','생활가전'),
 group('건조기','의류건조기|dryer','생활가전'),
 group('로봇청소기','로봇진공청소기|robot vacuum|robotic vacuum|로보청소기','청소기|생활가전'),
 group('청소기','진공청소기|vacuum cleaner|vacuum','생활가전'),
 group('에어컨','에어콘|냉방기|air conditioner','생활가전'),
 group('공기청정기','공기정화기|air purifier','생활가전'),
 group('선풍기','서큘레이터|써큘레이터|electric fan','생활가전'),
 group('제습기','dehumidifier','생활가전'),
 group('가습기','humidifier','생활가전'),
 group('난방기','온풍기|전기히터|전기난로|heater','생활가전'),
 group('의류관리기','스타일러|에어드레서','생활가전'),
 group('헤어드라이어','헤어드라이기|드라이기|hair dryer','생활가전'),
 group('다리미','의류스티머','생활가전'),
 group('전기면도기','면도기|shaver','생활가전'),
 group('전동칫솔','electric toothbrush','생활가전'),
 group('전자레인지','전자렌지|microwave oven|microwave','주방가전'),
 group('에어프라이어','에어프라이기|에어후라이기|에어후라이어|air fryer','주방가전'),
 group('전기밥솥','밥솥|압력밥솥|rice cooker','주방가전'),
 group('식기세척기','식세기|dishwasher','주방가전'),
 group('커피머신','커피메이커|에스프레소머신|coffee machine|coffee maker','주방가전'),
 group('믹서기','블렌더|믹서|blender','주방가전'),
 group('오븐','전기오븐|oven','주방가전'),
 group('전기포트','전기주전자|커피포트|electric kettle','주방가전'),
 group('인덕션','induction cooktop','주방가전'),
 group('토스터','토스트기|토스터기|toaster','주방가전'),
 group('정수기','water purifier','주방가전'),
 group('음식물처리기','음식물분쇄기','주방가전'),
 group('TV','티비|텔레비전|텔레비젼|테레비|television|스마트티브이|티브이','생활가전'),
 group('태블릿','태블릿PC|타블렛|태블렛|tablet','전자기기'),
 group('노트북','랩탑|랩톱|laptop|notebook','컴퓨터'),
 group('데스크탑','데스크톱|본체PC|desktop|조립PC','컴퓨터'),
 group('컴퓨터','computer|PC'),
 group('모니터','monitor','전자기기'),
 group('프린터','복합기|printer','전자기기'),
 group('키보드','keyboard','전자기기'),
 group('마우스','mouse','전자기기'),
 group('휴대폰','스마트폰|핸드폰|휴대전화|smartphone|mobile phone|cell phone|셀폰','전자기기'),
 group('스마트워치','smart watch','전자기기'),
 group('이어폰','이어버드|earbuds|earphones','전자기기'),
 group('헤드폰','헤드셋|headphones|headset','전자기기'),
 group('스피커','사운드바|speaker','전자기기'),
 group('즉석카메라','폴라로이드카메라|instant camera','카메라|전자기기'),group('미러리스','미러리스카메라|mirrorless camera|mirrorless','카메라|전자기기'),group('DSLR','DSLR카메라|DSLR camera','카메라|전자기기'),
 group('카메라','디지털카메라|camera','전자기기'),
 group('빔프로젝터','프로젝터|미니빔|projector','전자기기'),
 group('러닝머신','런닝머신|워킹머신|트레드밀|treadmill|워킹패드','운동기구'),
 group('실내자전거','실내사이클|실내싸이클|스핀바이크|스피닝바이크|헬스자전거|운동자전거|실내바이크|exercise bike|stationary bike','운동기구'),
 group('로잉머신','로잉기구|rowing machine','운동기구'),
 group('스텝퍼','스테퍼|stepper','운동기구'),
 group('아령','덤벨|dumbbell|dumbbells','운동기구'),
 group('바벨','역기|barbell','운동기구'),
 group('샌드백','펀칭백|punching bag','운동기구'),
 group('평행봉','parallel bars','운동기구'),
 group('줄넘기','줄넘기줄|jump rope|skipping rope','운동기구'),
 group('운동밴드','저항밴드|탄력밴드|풀업밴드|resistance band','운동기구'),
 group('짐볼','요가볼|exercise ball|gym ball','운동기구'),
 group('스쿼트랙','스쿼트렉|파워랙|squat rack','운동기구'),
 group('실내사이클트레이너','bike trainer','운동기구'),
 group('케틀벨','kettlebell','운동기구'),
 group('철봉','풀업바|풀업기구|치닝디핑|턱걸이기구','운동기구'),
 group('벤치프레스','벤치프레스기구|웨이트벤치|weight bench','운동기구'),
 group('혈압계','혈압측정기|blood pressure monitor','건강기구'),
 group('체중계','체지방계|체성분측정기|체지방측정기|body scale','건강기구'),
 group('체온계','thermometer','건강기구'),
 group('운동기구','헬스기구|피트니스기구|홈트기구|운동기기|운동장비|운동용품|fitness equipment|exercise equipment'),
 group('건강기구','건강기기|건강가전|건강용품|health equipment'),
 group('주방가전','주방기기|주방기구|조리가전|주방전기제품|kitchen appliances|kitchen appliance'),
 group('생활가전','가전제품|가전기구|생활기기|가정용가전|home appliances|appliances|가전'),
 group('전자기기','전자제품|electronics'),
 group('제빙기','ice maker','주방가전'),group('두유제조기','soy milk maker','주방가전'),
 group('워시타워','워시콤보','세탁기|건조기|생활가전'),group('요가매트','요가매트|yoga mat','운동기구'),
 group('트램펄린','트램폴린|trampoline','운동기구'),group('폼롤러','foam roller','운동기구'),
 group('게임패드','무선컨트롤러|gamepad|game controller','전자기기'),group('조이스틱','joystick','전자기기'),
 // USB, wireless and condenser describe different purchase options. Keep
 // these words as constraints instead of discarding them as type aliases.
 group('마이크','마이크로폰|microphone|mic','전자기기'),
 group('외장하드','외장HDD|external drive|external hard drive','저장장치|전자기기'),
 group('빔스크린','프로젝터스크린|projector screen','전자기기'),
 group('와플메이커','와플기계|waffle maker','주방가전'),
 group('재봉틀','미싱기|sewing machine','생활가전'),
 group('전기히터팬','온풍팬|fan heater','생활가전'),
 group('라디오','radio receiver','전자기기'),
 group('무선공유기','와이파이공유기|공유기|router','전자기기'),group('게임기','게임콘솔|game console','전자기기'),
 ...expanded
]
// Manufacturer and product line aliases are not model identifiers.
const audioMakers=[
 group('마오노','MAONO'),group('슈어','Shure'),group('피파인','FIFINE'),
 group('젠하이저','Sennheiser'),group('오디오테크니카','Audio Technica'),
 group('하이퍼엑스','HyperX'),group('로데','RODE')
]
export const audioAliases=audioMakers.flatMap(m=>m.aliases.filter(a=>/^[a-z ]+$/i.test(a)).map(alias=>({alias,brand:m.name})))
const makers=[
 ...audioMakers,
 // Brands visible in the public peripherals listings. Prefer the entire
 // maker name (e.g. 유니콘) over an embedded, unrelated brand (니콘).
 group('아이리버','iRiver'),group('유니콘','Unicorn'),group('지클릭커','G-Clicker|Gclicker'),
 group('다얼유','Dareu'),group('코시','COSY'),group('로이체','Royche'),group('앱코','ABKO'),
 group('스틸시리즈','SteelSeries'),group('펄사','Pulsar'),group('한성컴퓨터','Hansung Computer'),
 group('레이저','Razer'),group('큐센','QSENN'),group('컴스','COMS'),group('엑토','Actto'),
 group('COX','콕스'),group('AULA','아우라'),group('VGN'),group('아이노트','iNote'),group('에포메이커','Epomaker'),
 group('보쉬','Bosch'),group('마끼다','Makita'),group('디월트','Dewalt'),group('밀워키','Milwaukee'),
 group('캐논','Canon'),group('니콘','Nikon'),group('고프로','GoPro'),group('후지필름','Fujifilm'),
 group('커세어','Corsair'),group('키크론','Keychron'),group('닌텐도','Nintendo'),group('샌디스크','SanDisk'),
 group('씨게이트','시게이트|Seagate'),group('웨스턴디지털','Western Digital'),group('제이비엘','JBL'),
 group('앤커','앵커|Anker'),group('유그린','Ugreen'),group('벨킨','Belkin'),group('브리츠','Britz'),
 group('엔비디아','NVIDIA'),group('코콤','Kocom'),group('코맥스','Commax'),
 group('신일전자','Shinil'),group('한일전기','Hanil Electric'),
 group('LG','LG전자|엘지전자|엘지'),group('삼성','삼성전자|Samsung|Samsung Electronics'),
 group('애플','Apple'),group('다이슨','dyson'),group('샤오미','xiaomi'),group('소니','sony'),
 group('코지마','cozyma'),group('바디프랜드','바디프렌드|bodyfriend'),group('세라젬','ceragem'),
 group('휴테크','hutech'),group('누하스','nouhaus'),group('브람스','brams'),
 group('쿠쿠','cuckoo'),group('쿠첸','cuchen'),group('위니아','winia'),group('캐리어','carrier'),
 group('필립스','philips'),group('테팔','tefal'),group('코웨이','coway'),group('발뮤다','balmuda'),
 group('로보락','roborock'),group('드리미','dreame'),group('에코백스','ecovacs'),
 group('레노버','lenovo'),group('에이수스','asus|아수스'),group('에이서','acer'),group('HP','휴렛팩커드'),
 group('델','dell'),group('로지텍','logitech'),group('파나소닉','panasonic'),group('보스','bose'),
 group('오므론','omron'),group('멜킨','melkin'),group('이고진','egojin'),group('인바디','inbody')
]
const lines=[
 group('갤럭시탭','galaxy tab','태블릿'),group('갤럭시워치','galaxy watch','스마트워치'),
 group('갤럭시북','galaxy book','노트북'),group('갤럭시버즈','galaxy buds','이어폰'),
 group('갤럭시','galaxy','휴대폰'),group('아이폰','iphone','휴대폰'),group('아이패드','ipad','태블릿'),
 group('맥북','macbook','노트북'),group('애플워치','apple watch','스마트워치'),
 group('에어팟','airpods','이어폰')
]
// Alternative search hints still have to pass the original category, brand,
// model, attributes and seller validation on their way back from the source.
const suggestions:Record<string,string[]>={
 '안마의자':['코지마','마사지의자'],'컴퓨터':['데스크탑','노트북'],
 '주방가전':['전자레인지','에어프라이어'],'운동기구':['러닝머신','실내자전거'],
 '건강기구':['혈압계','체중계'],'생활가전':['청소기','세탁기'],
 '전자기기':['스마트폰','노트북'],'휴대폰':['자급제','스마트폰']
}


const clean=(s:string)=>s.normalize('NFKC').trim().replace(/\s+/g,' ').replace(/\b(LG|Samsung)(?=TV\b)/gi,'$1 ')
 .replace(/\bRØDE\b/gi,'RODE').replace(/\baudio-technica\b/gi,'Audio Technica')
const compact=(s:string)=>clean(s).toLowerCase().replace(/[\s,()·_-]+/g,'')
// Permit a short retail code by itself. Never widen the ordinary free-text
// gate to arbitrary one-letter strings, long identifiers or phone numbers.
export const shortModelTerm=(s:string)=>/^[a-z][ -]?\d{2,5}\+?(?: (?:[45]g|\d{2,4}g))?$/i.test(s)
export const privateModelMarker=(s:string)=>/일련번호|시리얼(?=\s*(?:번호|코드|[:#-]|[a-z]|\d{4}))|비밀번호|인증번호|주문번호|고객번호|민증|주민번호|기기번호|휴대폰\s*번호|imei|imsi|serial|password|passcode|account|address|invoice|receipt|\b(?:ssn|otp|pin\s*code|order\s*(?:id|number)|phone\s*(?:no|number))\b/i.test(s)
// Marketing series can be spaced, joined, or transliterated. Keep
// the series and generation together, only under the relevant brand.
// This is a search transform, not a licence to join different options.
function seriesNotation(input:string){
 if(/(?:^|[^a-z0-9])(?:jbl|제이비엘)/i.test(input)){
   const lines:Record<string,string>={플립:'FLIP',차지:'CHARGE',붐박스:'BOOMBOX',익스트림:'XTREME',파티박스:'PARTYBOX',고:'GO'}
   return input.replace(/(?:삼성\s*(?:공식\s*파트너|공식\s*판매점)\s*)?(JBL|제이비엘)(?=[\s-]*(?:FLIP|플립|차지|CHARGE|XTREME|익스트림|BOOMBOX|붐박스|파티박스|PARTYBOX|GO|고)\s*\d)/gi,'$1 ')
     .replace(/(FLIP|플립|차지|CHARGE|XTREME|익스트림|BOOMBOX|붐박스|파티박스|PARTYBOX|GO|고)[ -]*(\d{1,3})(?![a-z0-9])/gi,
        (_,word:string,n:string)=>(lines[word]||word.toUpperCase())+n)
 }
 if(/(?:캐논|canon)/i.test(input))return input.replace(/\bEOS[ -]?(?=R\d)/gi,'EOS ')
 return input
}
// Hints only, drawn from established product families, never substitutes
// for the exact requested series in a listing.
export function modelSection(input:string){
 const s=normalizeModelQuery(clean(input))
 if(/(?:jbl|제이비엘)/i.test(s)&&/\b(?:FLIP|CHARGE|BOOMBOX|XTREME|PARTYBOX|GO)\d+/i.test(s))return '스피커'
 if(/(?:캐논|canon)/i.test(s)&&/\bEOS\s+[RM]?\d/i.test(s))return '카메라'
 if(/(?:^|\s)WH[ -]?\d{3,4}[A-Z]{1,3}\d/i.test(s))return '헤드폰'
 if(/(?:^|\s)WF[ -]?\d{3,4}XM\d/i.test(s))return '이어폰'
 return ''
}
export function normalizeModelQuery(input:string){
 if(typeof input!=='string'||input.length>240||/[\x00-\x1f\x7f]/.test(input))return input
 return seriesNotation(input.normalize('NFKC'))
   .replace(/(다이슨|dyson)\s*[- ]?\s*(SV|V)[ -]?(\d{1,2})(?!\d)/gi,'$1 $2$3')
   .replace(/(로지텍|logitech)\s*(?=(?:[gmk]\s*\d|mx\s*(?:마스터|master|anywhere)))/gi,'$1 ')
   .replace(/(?<![a-z0-9])([gmk])\s+(\d{3,4})(?=[^a-z0-9]|$)/gi,'$1$2')
   .replace(/(?<![a-z0-9])(?:PS|플스|PlayStation|플레이스테이션)\s*([45])(?=pro\b|slim\b|[^a-z0-9]|$)/gi,'플레이스테이션 $1 ').replace(/ +/g,' ').trim()
   .replace(/\bRØDE\b/gi,'RODE')
   .replace(/(galaxy|갤럭시)\s*(?=[samf][ -]?\d{2}(?!\d))/gi,'$1 ')
   .replace(/(?<![a-z0-9-])([samf])[ -]?(\d{2})(?=ultra\b|plus\b|edge\b|fe\b|[^a-z0-9]|$)/gi,
     (_,prefix:string,digits:string)=>prefix.toUpperCase()+digits)
   .replace(/(?<![a-z0-9-])([SAMF]\d{2})\+(?=$|\s|[가-힣])/g,'$1 플러스')
   .replace(/(?<![a-z0-9-])([samf]\d{2})(?=ultra\b|plus\b|edge\b|fe\b|울트라|플러스|엣지|에지)/gi,'$1 ')
}
// A short series code is a retrieval hint, never proof of a phone. A title
// must independently identify the family or manufacturer and device.
function phoneSeries(s:string){
 const series=s.match(/(?<![a-z0-9-])([samf]\d{2})(?![a-z0-9])/i)?.[1]?.toUpperCase()
 if(!series)return ''
 const named=line(s),maker=brand(s),label=category(s)
 if(named&&named.name!=='갤럭시'||maker&&maker.name!=='삼성'||label&&label.name!=='휴대폰')return ''
 if(named||maker||label||/^S\d{2}(?:$|\s|[가-힣])/.test(s))return series
 return ''
}
// Only for routing and matching search text. Never rewrite the seller's
// title or use a family name as the verified model of a sale option.
function foldingPhone(s:string){
 if(!/폴드|플립|fold|flip/i.test(s))return
 const match=/(?<![a-z0-9가-힣])(?:삼성(?:전자)?[ -]*|samsung[ -]*)?(?:(?:갤럭시|galaxy)[ -]*)?(?:(?:제트|z)[ -]*)?(폴드|플립|fold|flip)[ -]*([1-9]\d?)(?=ultra\b|plus\b|fe\b|[^a-z0-9.]|$)/i.exec(s)
 if(!match)return
 const maker=brand(s),family=line(s),label=category(s)
 if(maker&&maker.name!=='삼성'||family&&family.name!=='갤럭시'||label&&label.name!=='휴대폰'||/jbl|제이비엘/i.test(s))return
 const fold=/^(?:폴드|fold)$/i.test(match[1])
 const rest=s.replace(match[0],' ')
 return {rest,en:(fold?'Fold':'Flip')+match[2],ko:(fold?'폴드':'플립')+match[2]}
}
function index(rows:Group[]){
 const byKey=new Map(rows.flatMap(g=>g.aliases.map(s=>[compact(s),g] as const)))
 const pattern=new RegExp([...byKey.keys()].sort((a,b)=>b.length-a.length).map(s=>{
   const short=/^[a-z]{2,3}$/.test(s)||/^[a-z]+$/.test(s)&&audioMakers.includes(byKey.get(s)!)
   return (short?'(?<![a-z0-9])':s==='델'?'(?<![가-힣])':'')+
     [...s].join('\\s*')+(short?'(?![a-z])':s==='델'?'(?![가-힣])':s==='마이크'?'(?!\\s*로(?!\\s*폰))':'')
 }).join('|'),'i')
 return (s:string)=>{
   const found=pattern.exec(s)
   if(!found)return
   const row=byKey.get(compact(found[0]))!
   return {...row,raw:found[0]}
 }
}
const category=index(categories),indexedMaker=index(makers),line=index(lines)
const groupNames=new Map(categories.map(g=>[g.name,g]))
const micLabel=index([groupNames.get('마이크')!])
// These are search aliases and directory hints only. In particular, 지슈스
// (SUPERSTRIKE) and 지슈라 (SUPERLIGHT) are *different* Logitech lines.
// Never turn a nickname, family or generation into a verified model number.
const mouseLines=[
 {series:'SUPERSTRIKE',maker:'로지텍',pattern:/(?:(?:g|지)?\s*(?:pro|프로)\s*(?:x|엑스)\s*(\d{1,2})?\s*)?(?:super[\s-]*strike|슈퍼\s*스트라이크|지\s*슈\s*스)/i},
 {series:'SUPERLIGHT',maker:'로지텍',pattern:/(?:(?:g|지)?\s*(?:pro|프로)\s*(?:x|엑스)\s*(\d{1,2})?\s*)?(?:super[\s-]*light|슈퍼\s*라이트|지\s*슈\s*라)/i},
 {series:'MX Master',maker:'로지텍',pattern:/mx\s*(?:마스터|master)/i},
 {series:'MX Anywhere',maker:'로지텍',pattern:/(?:mx\s*|(?<=로지텍\s|logitech\s))(?:애니웨어|anywhere)/i},
 {series:'Viper',maker:'레이저',pattern:/바이\s*퍼|viper/i},
 {series:'DeathAdder',maker:'레이저',pattern:/데스\s*[에애]더|death[\s-]*adder/i},
 {series:'Basilisk',maker:'레이저',pattern:/바실리스크|basilisk/i},
 {series:'Orochi',maker:'레이저',pattern:/오로치|orochi/i},
 {series:'Cobra',maker:'레이저',pattern:/코브라|cobra/i}
]
function mouseLine(s:string){
 const device=/마\s*우\s*스|mouse|로지텍|logitech|레이저|razer/i.test(s)
 for(const line of mouseLines){
   const match=line.pattern.exec(s)
   if(!match)continue
   const rest=s.slice(match.index+match[0].length)
   const version=rest.match(/^[\s-]*(?:v\s*|브이\s*)?(\d{1,2})(?!\d|[.]\d|\s*(?:개|팩|대|원|세트|khz|hz|dpi|ghz|kg|g\b|mm))(?:\s*세대)?/i)
   const generation=version?.[1]||match[1]||''
   // Short generic words such as Cobra also describe many non-mouse
   // products. A brand, the device type or a qualified name is required.
   if(!device&&!generation&&!/pro|프로|^지\s*슈|^mx|deathadder|데스[에애]더/i.test(match[0])&&
     !(['Viper','SUPERSTRIKE','SUPERLIGHT'].includes(line.series)&&compact(s)===compact(match[0])))continue
   const suffix=rest.slice(version?.[0].length||0)
   const variant=suffix.match(/^[\s-]*(?:pro(?:\s*se\b)?|프로(?:\s*se\b)?|dex|덱스|se|hyperspeed|하이퍼스피드|essential|에센셜|[csx])(?![a-z])/i)?.[0]||''
   const kind=variant.trim().replace(/^-+\s*/,'').replace('프로','PRO').replace('덱스','DEX')
     .replace('하이퍼스피드','HYPERSPEED').replace('에센셜','ESSENTIAL').replace(/\s/g,'').toUpperCase()
   return {series:line.series,maker:line.maker,generation,kind,raw:match[0]+(version?.[0]||'')+variant}
 }
}
export function mouseSeries(title:string){
 return typeof title==='string'&&title.length<=240?mouseLine(clean(title))?.series||'':''
}
function brand(s:string){
 // “로드” also denotes a road/bike. Restrict that spelling to microphone
 // titles and require a word boundary rather than matching arbitrary text.
 if(/(?:^|\s)로드(?:\s|$)/.test(s)&&micLabel(s)&&!indexedMaker(s))return {...indexedMaker('RODE')!,raw:'로드'}
 const maker=indexedMaker(s)
 // Laser is also a technology, unicorn a motif. Only accept ambiguous
 // Korean names as makers in a peripheral context or on their own.
 if(maker&&['레이저','유니콘','AULA'].includes(maker.name)&&/[가-힣]/.test(maker.raw)&&
   compact(s)!==compact(maker.raw)&&!/마우스|키보드|헤드셋|mouse|keyboard|headset|razer|aula/i.test(s)&&
   !(maker.name==='레이저'&&mouseLine(s)?.maker===maker.name))return
 return maker
}
export function audioBrand(s:string){
 const maker=equipmentBrand(s)
 return audioMakers.some(m=>m.name===maker)?maker:''
}
const builtInMic=/마이크(?:내장|탑재|포함|지원|기능)|내장(?:형)?마이크|builtinmic|withmic|integratedmic|mic(?:rophone)?built(in|into)/
function classify(s:string){
 const explicit=category(s),family=line(s)
 if(!explicit&&/(?:다이슨|dyson)\s+(?:SV|V)\d{1,2}s?(?![a-z0-9])/i.test(s))return {...groupNames.get('청소기')!,raw:''}
 if(compact(s)==='한성컴퓨터')return
 // The manufacturer 한성컴퓨터 contains 컴퓨터, and laptop/PC often only
 // describe the host. Keep the peripheral as the requested product.
 if(explicit&&['컴퓨터','데스크탑','노트북','전자기기'].includes(explicit.name)){
   const input=s.match(/마\s*우\s*스|키\s*보\s*드|\bmouse\b|\bkeyboard\b/i)
   if(input)return category(input[0])
 }
 if(!explicit&&!family&&mouseLine(s))return {...groupNames.get('마우스')!,raw:''}
 // A GPU series can be a lookup hint, but is not a computer model.
 if(!explicit&&!family&&/\b(?:rtx|gtx)\s?\d{4}(?!\d)/i.test(s))return {...groupNames.get('그래픽카드')!,raw:''}
 // A computer or camera may be the host rather than the item for sale.
 // Do not do this for a headset, phone or recorder with an integrated mic.
 if(explicit&&['컴퓨터','데스크탑','노트북','휴대폰','카메라','전자기기'].includes(explicit.name)){
   const mic=micLabel(s)
   if(mic&&!builtInMic.test(compact(s)))return mic
 }
 if(!explicit&&!family&&/자급제|공기계/.test(s))return {...groupNames.get('휴대폰')!,raw:'휴대폰'}
 if(explicit&&!['전자기기','생활가전'].includes(explicit.name))return explicit
 if(family)return {...groupNames.get(family.parents[0])!,raw:family.raw}
 return explicit
}
export function equipmentCategory(s:string){
 if(typeof s!=='string')return ''
 const q=normalizeModelQuery(clean(s))
 return classify(q)?.name||(phoneSeries(q)||foldingPhone(q)?'휴대폰':'')
}
// Routing only. A short code can be shared with unrelated products and
// must still match the individual seller's title and selected option.
export function peripheralHint(raw:string){
 const term=normalizeModelQuery(clean(raw)),label=equipmentCategory(term)
 if(label)return label==='마우스'||label==='키보드'?label:''
 const code=equipmentModel(term),key=compact(term)
 if(/^(?:G|M)\d{3,4}[A-Z]?$/.test(code))return '마우스'
 if(/^K\d{3,4}[A-Z]?$/.test(code)||/mxkeys/.test(key))return '키보드'
 return ''
}
export function equipmentBrand(s:string){return typeof s==='string'&&footwearQuery(s)&&/나이키|nike/i.test(s)?'나이키':typeof s==='string'?brand(clean(s))?.name||'':''}

const unit=/^(?:\d+(?:\.\d+)?(?:cm|mm|g|l|ml|kg|inch|in|mah|wh|hz|khz|mhz|ghz|tb|gb|mb|k|kw|w|v|p|d|bit|pc|pcs|ch|hp|dpi|gen|rpm|m|m2|kgf|pa|nit|mbps|inch|lpm)|\d+x\d+(?:x\d+)?|(?:wifi|usb|hdmi|hdr|ddr|ram|ios|android|ver)\d+)$/i
function models(raw:string){
 // V3PRO and V3 Pro are the same family qualifier, not two IDs. Preserve
 // any independent OEM code (e.g. RZ01-0563) in the rest of the title.
 const term=normalizeModelQuery(clean(raw)),line=mouseLine(term)
 const source=(line?term.replace(line.raw,' '):term).toUpperCase().replace(/[-‐‑–]/g,'-').replace(/\s+-\s+/g,' ')
   .replace(/(로지텍|LOGITECH)\s+G\s+(?=G\d{3,4}\b)/g,'$1 ')
   .replace(/\b\d{2,3}\s*(?:키|KEYS?\b)/g,' ')
   .replace(/\b([A-Z]{1,4})\s+((?:[A-Z]?\d{2,}[A-Z0-9]{1,12}|[A-Z]{2,3}\d|[0-9]{2}))\b/g,(all,prefix,tail)=>
    /^(?:LG|TV|AI|HP|PC|UHD|QLED|LED|OLED|FHD|ASUS|SONY|DELL|RAM|USB|RGB|XLR|MIC|RODE|ZOOM|WAVE|AULA|COX|VGN|ABKO|COMS|MX)$/.test(prefix)||unit.test(tail)||
    /^\d{2}$/.test(tail)&&!micLabel(raw)&&!audioBrand(raw)&&raw.trim().toUpperCase()!==all?all:prefix+'-'+tail)
 const found=new Set<string>()
 for(const token of source.match(/[A-Z0-9]+(?:-[A-Z0-9]+)*/g)||[]){
   const id=token.replaceAll('-','')
   if(id.length<3||id.length>26||/^\d+IN\d+$/.test(id)||!/[A-Z]/.test(id)||!/\d/.test(id)||unit.test(id)||
      /^(?:IPHONE|GALAXY|IPAD|MACBOOK|AIRPODS|APPLEWATCH)\d/.test(id))continue
   // Short codes are often marketing acronyms. Accept them as model
   // evidence only when repeated as a separate selected option or the
   // complete input is that code. Avoid treating USB, 4K or AI as SKUs.
   const short=/^(?!USB|HDR|HDMI|DDR|LED|WIFI|RAM|GEN|WIN|UHD|FHD|SSD|HDD|CPU|GPU|IOS|AI)[A-Z]{2,3}\d$/.test(id)&&
     (source===token||Array.from(source.matchAll(new RegExp('\\b'+token+'\\b','g'))).length>=2)
   // Long, hyphenated product codes can have just one digit. Exclude
   // connection labels such as USB-TYPE3A and other technology names.
   const segmented=/^(?!USB|HDMI|DDR|WIFI|HDR|RAM|GEN|SSD|HDD|CPU|GPU)[A-Z]{2,4}-[A-Z]{2,4}\d[A-Z]{2,4}$/.test(token)
   if(!short&&!segmented&&(id.match(/\d/g)||[]).length<2&&!/^[A-Z]{1,4}\d[A-Z]{1,4}$/.test(id)&&!/^[A-Z]{4,6}\d$/.test(id))continue
   // Component codes, operating systems and memory specifications do not
   // identify a finished computer or a unique retail configuration.
   if(/^(?:(?:RTX|GTX|RX(?=\d{3})|WIN(?:DOWS)?|RYZEN|COREI|I[3579](?=\d{4})|R[3579](?=\d{4})|DDR|LPDDR|DDR[345]|NVME|SSD|HDD|GDDR|GEN)\d+(?:TI|SUPER|X|X3D|H|U|F|K|KF|PRO|HOME)?|\d+(?:GB|TB|MB)(?:RAM|SSD|HDD|DDR[345])?)$/.test(id))continue
   found.add(id)
 }
 return [...found]
}
export function equipmentModel(s:string){
 if(typeof s!=='string'||s.length>240)return ''
 const codes=models(s)
 // A marketed phone family on a listing is not an OEM model number. If
 // the seller prints only that family here, use the selected spec field.
 if(codes.length===1&&/^(?:[SAMF]\d{2}|(?:FOLD|FLIP)\d{1,2})$/.test(codes[0])&&classify(clean(s))?.name==='휴대폰')return ''
 if(codes.length===2&&line(clean(s))&&codes.some(c=>/^(?:[A-Z]\d\d|FOLD\d+|FLIP\d+)$/.test(c))){
   // Mobile series codes often accompany the longer OEM identifier.
   return codes.find(c=>c.length>=6&&!/^(FOLD|FLIP)\d+$/.test(c))||''
 }
 return codes.length===1?codes[0]:''
}
export function printedModel(title:string){
 const id=equipmentModel(title)
 if(!id)return ''
 // Preserve the punctuation the provider printed whenever possible.
 return clean(title).match(new RegExp('(?<![a-z0-9])'+[...id].join('[-‐‑– ]*')+'(?![a-z0-9])','i'))?.[0]||id
}
// Only a printed model in the title or the selected detail's model field
// is evidence. Query hints and neighbouring cards cannot supply a model.
export function verifiedModel(row:{title:string;provider:string;note?:string}){
 // Merchant editions and fixed-weight exercise gear can have no OEM code.
 // These identifiers are the published variant name, never a serial number.
 if((row.provider==='레이저몰'||row.provider==='레이저스토어')&&/^레이저(?:코리아)? /.test(row.title)&&/V[1-9]\d*.*(?:Edition|블랙|화이트|Black|White)/i.test(row.title))return row.title
 const labeled=row.provider==='굿Buy'?row.note?.match(/^선택 옵션 총액 · 모델명 ([a-zA-Z0-9 ‐‑–-]{3,34}\+?)$/)?.[1]:''
 const shown=printedModel(row.title)||(labeled?printedModel(labeled):'')
 return shown&&labeled===shown+'+'?labeled:shown
}
// Apply the same exclusions to every source, including previously returned
// rows. An explicit constraint is different from missing shipping data.
export function equipmentCondition(title:string){
 if(footwearQuery(title))return '사이즈·재고 미확인'
 const s=compact(title)
 if(/렌탈|렌털|구독|할부|약정가입|대여|리퍼|회원가|쿠폰|보상판매|신용카드|제휴카드|카드할인|청구할인|캐시백|번호이동|신규개통|최소구매|최소주문|묶음구매|포인트차감|선납|계약금|본체제외|실외기(?:미포함|별도|별매)|예약금|방문수령만|매장수령만|착불필수/.test(s))return '조건 없는 본체 판매가 미확인'
 if(/설치(?:비용?|료|서비스|공사)(?:별도|별매|미포함|불포함|제외|추가|만|유료|현장결제)|(?:별도|추가|유료)설치비|기본설치(?:별도|제외|미포함)|설치비[:：]?[₩￦]?[1-9]|시공비|배관비별도|추가금필수/.test(s))return '설치비 별도 또는 추가 비용 조건'
 if(/지역(?:제한|별가격|한정)|도서산간불가|수도권|서울경기|경기인천|경남지역|제주도?(?:전용|제외|한정)/.test(s)||
   /에어컨|배송|설치|직배|배달/.test(s)&&/(?:서울|경기|인천|부산|대구|경북|경남|충남|충북|대전|울산|전남|전북|제주|강원|광주|김해|양산|수원|세종)/.test(s))return '지역별 설치·배송 조건 확인 필요'
 return ''
}
export function equipmentSelection(value:string){
 const ids=value.split(',')
 if(!value||ids.length>4||new Set(ids).size!==ids.length||
     ids.some(id=>!/^(?:굿Buy:[1-9]\d{0,10}|(?:텐바이텐|20PERCENT):[1-9]\d{0,14})$/.test(id)))return []
 return ids
}
const accessory=/보호필름|강화유리|케이스|교체용|리모컨|리모콘|교체부품|부속품|호환용|호환부품|전용필터|교체필터|먼지봉투|먼지통|담요|덮개|커버|거치대|받침대|방진패드|수납장|보호대|전용가방|벽걸이브라켓|브래킷|브라켓|어댑터|아답터|전원선|케이블|이어팁|청소솔|충전기|멀티탭|장난감|완구|미니어처|종이모형|피규어|도서|교재|스티커|키링|파우치|청소세제|세정제|세탁세제|클리너|보관용기|정리함|마그넷|냉장고자석|스킨|마우스패드|보호패드|실외기만|필터세트|용필터|필터$|배터리$|매뉴얼|사용설명서|수리용|설치비만|청소서비스|이전설치|충전독|screenprotector|replacement|remotecontrol|protectivecase|accessor(?:y|ies)|cover$|cable$/
const unacceptable=/렌탈|렌털|랜탈|대여|구독|할부|월납|월요금|월\d+원|(?<!무)약정|기기변경|번호이동|요금제|공시지원금|구매대행|중고|리퍼|전시품|매장전시|전시상품|새상품급|반품상품|rental|refurbished|preowned|subscription/
const other=/태블릿영양제|비타민|영양제|멀티비타|사료|덴탈껌|강아지|고양이|홍삼|젖병|반려동물|강아지|화장품|라면|생닭|닭고기|우유|새우깡|생수|두부|샴푸|화장지|물티슈|립밤|건전지|과자|젤리|음료|애플망고|애플주스|애플파이|applejuice|applepie|applesauce|캡슐커피(?!머신)|커피캡슐|커피원두|세제|생리대|도시락|세탁조|기프트카드|상품권/
const parts=/호환|교환용|리필용|호스|연결관|밸브|거름망|수납선반|문고정|도어스토퍼|세탁기청소|빨래망|세탁망|세탁기망|세탁주머니|세탁기용품|세탁조|방진매트|필터|바람막이|가림막|보조샤시|보조샷시|칸막이|먼지봉투|정리용기|정리통|수납용기|잡곡통|냉장고정리|정리트레이|정리선반|접착식|장식품|자석|낚시|낚핑|봉돌채비|tv홈쇼핑|장식장|tv선반|@|렌탈료|원격제어기|안마의자용|시트커버|보호시트|소모품|액세서리|악세사리|보호대|침대시트|러닝벨트|컵홀더|장갑|맥세이프|오토클리커|스마트톡|그립톡|스마트링|세탁기전용관리제|전용관리제|거치용|충전패드|리필서비스|교체서비스|청소천|청소기구|밀대봉|필터용|상품권|카트리지|수납선반|매직블럭|탈취제|고정클립|마운트|보호유리|정품배터리|교체배터리|필름|소프트웨어|배경화면|티비다이|tv다이|tv동물농장|센시티비티|실외기단품|소모품|vitatablet|mattress|replacementpart|tvstand|wallmount|powercord|wallbracket|protectors|cleaningkit|filtercartridge|replacementfilter|poweradapter/
function exclude(s:string){
 const k=compact(s)
 if(unacceptable.test(k)||other.test(k))return true
 if(/마우스|mouse/.test(k)||mouseLine(s)){
   if(/볼펜|샤프심|형광펜|플래너|다이어리|문구세트|달력|손목쿠션|리필|인형|그립테이프|스케이트|피트|수리용|휠교체|클릭스위치|번지대|마우스번지|패드|번들|스왑세트|동글(?:만|이?\+|단품|$)|bundle|griptape|mousepad|mousefeet|mouseskates|mouseswitch|mousegrip|mousebungee|planner|ballpoint/.test(k))return true
   if(/\+(?:무선|블루투스)?(?:충전팩|충전독|무선베이스|동글|키보드|스왑|장패드)|(?:마우스|mouse)\+(?:그립|무선충전)|\d(?:pro)?[\/|](?:v?\d|dex|se|pro)/.test(k))return true
 }
 // Replacement parts often mention only the host code, omitting "mouse".
 if(/마우스|mouse|키보드|keyboard|로지텍|logitech|(?:^|[^a-z0-9])[gmk]\d{3,4}/.test(k)&&
    /그립테이프|마우스피트|피트(?:세트|단품|교체|스티커|$)|스위치(?:교체|수리|단품|리무버|풀러)|키캡(?:세트|리무버|풀러|단품|교체|굿즈)|키캡.*(?:자판수제|굿즈|연마)|키보드스킨|수신기(?:단품|$)|(?:리시버|동글)(?:만|단품|$)|keycapset|griptape|mousefeet|mouseskates|usbreceiver$/.test(k))return true
 if(/마우스|mouse|키보드|keyboard/.test(k)&&(
   /마우스(?:피트|발|스케이트|번지|그립|수리|스위치|케이스|휠교체|전용|부품)|마우스용|그립테이프|피트세트|키캡리무버|키보드(?:청소|스위치|받침|팜레스트|전용|부품)|키보드용|mouse(?:pad|feet|skates|grip|switch|bungee)|keycap(?:s|puller)|wristrest|(?:리시버|수신기|동글)(?:만|단품|별매|전용|교체용|$)/.test(k)||
   /(?:키보드|keyboard).*(?:마우스|mouse)|(?:마우스|mouse).*(?:키보드|keyboard)/.test(k)))return true
 if(/드릴(?:용|날|비트)|톱날|드라이버비트|웹캠가리개|내솥단품|교체날|드릴척|drillbits?|sawblade|webcamshutter|프로젝터.*송신기|충전단자/.test(k))return true
 if(/플레이스테이션|playstation|플스|엑스박스|xbox|닌텐도스위치|nintendoswitch|스팀덱|steamdeck/.test(k)&&
    /게임팩|게임칩|게임타이틀|조이콘|컨트롤러|조이스틱|듀얼센스|그립|다운로드|게임패드|전용독|디스크드라이브|변환기|컨버터|리더기|controller|joycon|gamepad|gamecard|downloadcode|converter/.test(k))return true
 if((micLabel(s)||audioBrand(s))&&/마이크(?:로폰)?(?:용|암|받침|홀더|솜|캡|헤드커버|교체|삼각대|포트|단자)|스탠드(?!형마이크)|붐암|붐대|쇼크마운트|팝필터|윈드스크린|삼각대|거치용품|클램프|송신기(?:전용|단품|만|$)|수신기(?:전용|단품|만|$)|boomarm|tripod|shockmount|windscreen|popfilter|(?:mic|microphone)(?:holder|stand|arm|cover|mount|cable|adapter|clip|receiveronly|port|jack)|(?:stand|holder|arm|adapter|cable|case)for|(?:holder|stand|mount|adapter|case)$/.test(k))return true
 if(/갤럭시|아이폰|휴대폰|핸드폰|휴대전화|셀폰|스마트폰|자급제|공기계|galaxy|iphone|smartphone|mobilephone|cellphone|s\d{2}/.test(k)){
   if(/스트랩|카메라렌즈|액정보호|액정교체|수리부품|공갈폰|목업|호환|유심칩|case|screenguard|protector|charger|lanyard|replacement|lenscover|strap|skin|temperedglass|flipcover|backcover|dummyphone|renewed|openbox|usedphone/.test(k))return true
   // Read grades before compact() removes their delimiters (e.g. S급_블랙).
   if(/(?:^|[\s(_\[-])특?[sab]{1,3}급(?=$|[\s)\]_,/-])/i.test(s))return true
 }
 // Category words also occur in furniture, merchandising and maintenance.
 if(/윈드바이저|풍향조절기|거치식풍향|에어컨(?:가드|날개|바람|청소)|방풍판|선반|수납용|렌지대|레인지대|밥솥다이|스탠드다이|컴퓨터(?:의자|책상)|(?:냉장고|청소기|세탁기|전자렌지|tv)(?:편$|모형|인형)|winddeflector|computerdesk|computerchair|phonestand|phonecase|fridgemagnet|simcard|starterkit|renttoown|installment/.test(k))return true
 if(/에어건|송풍기|블로워/.test(k)&&/청소기/.test(k)&&!/흡입|진공/.test(k))return true
 if(/청소기|vacuum|다이슨|dyson/.test(k)&&
    /브러[시쉬]|교체헤드|롤러헤드|청소기헤드|전용헤드|헤드단품|(?:파이프|연장봉|노즐|먼지컵|먼지함|먼지봉투|모터부품|배터리팩|소프트롤러|트리거버튼|청소기용|헤드교체)|(?:brush|filter|battery|roller|nozzle|extensiontube|accessor|replacement|vacuumhead|cleanerhead|compatiblewith)/.test(k))return true
 if(/공기계.*검수|검수완료|등급공기계|파손폰|가개통|단순개봉|특?[sab]+등급|특?[sab]급(?:_|공기계|중고|폰)/.test(k))return true
 if(/러그|카페트|카펫|(?<!요가|전기)매트/.test(k)&&!/(?:안마의자|런닝머신|러닝머신)[^+]*\+(?:전용)?(?:러그|카페트|카펫|pvc조각매트)세트.*방문설치/.test(k))return true
 // An included HEPA filter is a device specification. A replacement
 // cartridge, compatibility list, or loose hose is not a complete device.
 let item=k.replace(/(?:hepa|헤파)필터(?:장착|탑재|내장|포함|적용)/g,'')
 // A charger may be sold independently. Never relax the exclusion on a host device.
 if(/배터리|충전기|멀티탭/.test(item)){
   const device=category(s)
   if(device&&['보조배터리','충전기','멀티탭'].includes(device.name)&&!line(s)&&!/\b[samf]\d{2}\b/i.test(s))item=item.replace(compact(device.raw),'')
 }
 return accessory.test(item)||parts.test(item)
}
function safe(s:string){
 if(typeof s!=='string'||s.length>100)return false
 if(privateModelMarker(s.normalize('NFKC')))return false
 return !privateQuery(s.normalize('NFKC').replace(/휴대\s*전화/g,'휴대폰'))&&
   !/(?:\d[- .]?){8}|주문번호|카드번호|일련번호|시리얼|이메일|우편번호|연락처|비밀번호|[{}<>@\\]|(?:https?|www\.|imei|serial)/i.test(s)
}
import {accessoryIntent,partSearch,requestedPart} from './catalog-intent.ts'
import {footwearMatches,footwearQuery} from './footwear.ts'
// Clothing sizes and style codes need model-level comparison without
// inheriting electronics categories or device-specific price rules.
export function modelSearch(q:string){
 return isEquipment(q)||safe(q)&&footwearQuery(q)
}
export function isEquipment(q:string){
 if(!safe(q)||nonDeviceIntent(q)||footwearQuery(q))return false
 const s=normalizeModelQuery(clean(q))
 if(exclude(s))return false
 return !!(classify(s)||brand(s)||foldingPhone(s)||equipmentModel(s))
}
export function equipmentTerms(q:string){
 if(!modelSearch(q))return []
 if(footwearQuery(q))return [q]
 const part=partSearch(q)
 if(part)return [...new Set([q,...part.alternatives])].slice(0,3)
 const s=normalizeModelQuery(clean(q)).replace(/휴대\s*전화/g,'휴대폰')
 const folded=foldingPhone(s)
 if(folded){
   const suffix=phoneVersion(s)
   const localized=suffix?({'plus':' 플러스','ultra':' 울트라','edge':' 엣지','fe':' FE'}[suffix]||''):''
   const code=printedModel(folded.rest)
   return [...new Set([code.length>=6?code:'','갤럭시 Z '+folded.ko+localized,'Galaxy Z '+folded.en+(suffix?' '+suffix:''),s])]
     .filter(v=>v&&safe(v)&&v.length<=55).slice(0,3)
 }
 const series=phoneSeries(s)
 if(series){
   const variant=phoneVersion(s)
   const suffix=variant?({'plus':' 플러스','ultra':' 울트라','edge':' 엣지','fe':' FE'}[variant]||''):''
   const code=printedModel(s)
   return [...new Set([code.length>=6?code:'','갤럭시 '+series+suffix,series,s])].filter(v=>safe(v)&&v.length<=55).slice(0,3)
 }
 const label=micLabel(s)||category(s),maker=brand(s),family=line(s)
 const id=equipmentModel(s)
 const mouse=mouseLine(s)
 if(mouse&&(!label||label.name==='마우스')){
   const {series,generation,kind}=mouse
   const name=series==='SUPERSTRIKE'?'PRO X'+(generation||(/지\s*슈\s*스/.test(mouse.raw)?'2':''))+' SUPERSTRIKE':
     (series==='SUPERLIGHT'?'PRO X ':'')+series+(generation?' '+(mouse.maker==='레이저'?'V':'')+generation:'')
   const model=name+(kind?(['S','C'].includes(kind)?'':' ')+kind.replace('PROSE','Pro SE'):'')
   const localized=(maker?.name||mouse.maker)+' '+model
   return [...new Set([localized,model,s])].filter(v=>safe(v)&&v.length<=55)
 }
 if(label?.name==='마이크'||!label&&audioBrand(s)){
   // These are lookup phrases only. Brand-only or English queries must reach
   // Korean listings, and Korean queries must also reach English brand titles.
   const phrase=(en:boolean)=>{
     let value=s
     for(const g of [maker,label]){
       if(!g)continue
       const word=en?g.aliases.find(a=>/^[a-z ]+$/i.test(a)):g.name
       if(word)value=value.replace(g.raw,' '+word+' ')
     }
     return clean(value)
   }
     const terms=[phrase(false),id||micAttributes(phrase(true)),s]
   if(maker)terms.push(maker.name)
   else terms.push('마이크로폰')
   return [...new Set(terms)].filter(v=>safe(v)&&v.length<=55).slice(0,3)
 }
 const normalized=label?s.replace(label.raw,label.name):family?s.replace(family.raw,family.name):s
 const translated=maker?normalized.replace(maker.raw,maker.name):normalized
 const terms=new Set([translated])
 if(id)terms.add(id)
 if((label&&expanded.some(row=>row.name===label.name))||(maker&&!label))terms.add(equipmentEnglish(s))
 if(label){
   const alternatives=suggestions[label.name]||label.aliases.filter(v=>v!==label.name&&/[가-힣]/.test(v))
   for(const word of alternatives){
     if(brand(word)&&(maker||id||s!==label.raw))continue
     terms.add(translated.replace(label.name,word))
   }
 }
 terms.add(s)
 return [...terms].filter(v=>safe(v)&&v.length<=55).slice(0,3)
}

function sameGroup(want:Group,got:Group){
 if(want.name==='음향기기'&&/^(마이크|스피커|이어폰|헤드폰|라디오)$/.test(got.name))return true
 if(want.name==='PC주변기기'&&/^(프린터|마우스|키보드|모니터)$/.test(got.name))return true
 if(want.name===got.name||got.parents.includes(want.name))return true
 if(want.name==='전자기기')return got.parents.includes('컴퓨터')||got.name==='컴퓨터'||got.name==='TV'
 return want.name==='생활가전'&&got.parents.includes('주방가전')
}
function normalizedLabel(s:string){
 return s.toLowerCase().replace(/프로\s*맥스/g,'promax').replace(/플러스|\+/g,'plus').replace(/울트라/g,'ultra')
  .replace(/엣지|에지/g,'edge').replace(/게이밍/g,'gaming').replace(/무선/g,'wireless').replace(/유선/g,'wired')
  .replace(/프로/g,'pro').replace(/미니/g,'mini').replace(/블랙/g,'black').replace(/화이트/g,'white')
  .replace(/인치|inch(?:es)?|["″]/g,'inch').replace(/리터/g,'l').replace(/킬로그램|키로/g,'kg')
}
function peripheralWords(s:string){
 return s.replace(/무\s*선/g,' wireless ').replace(/유\s*선/g,' wired ')
  .replace(/블루\s*투스/gi,' bluetooth ').replace(/무소음|저소음/gi,' silent ')
  .replace(/버티컬|수직형/gi,' vertical ').replace(/기계식/g,' mechanical ')
  .replace(/MX\s*(?:마스터|master)/gi,' MX Master ').replace(/MX\s*(?:애니웨어|anywhere)/gi,' MX Anywhere ')
  .replace(/라이트스피드/gi,' LIGHTSPEED ').replace(/데스[에애]더/gi,' DeathAdder ')
  .replace(/페이커/gi,' Faker ').replace(/에디션/gi,' edition ')
  .replace(/검정색?|검은색/gi,' black ').replace(/흰색/gi,' white ')
}
function micAttributes(s:string){
 return s.replace(/콘덴서|컨덴서/gi,'condenser').replace(/다이내믹|다이나믹/gi,'dynamic')
   .replace(/무선/gi,'wireless').replace(/유선/gi,'wired')
   .replace(/탁상(?:형|용)?|데스크탑|데스크톱|tabletop/gi,'desktop')
   .replace(/방송용/gi,'streaming').replace(/게이밍/gi,'gaming')
   .replace(/흰색/gi,'white').replace(/검정(?:색)?/gi,'black')
}
function micVersion(s:string,id:string){
 // A variant following a printed model belongs to that model. Do not use a
 // colour or unrelated word elsewhere in the listing as a variant.
 const code=[...id].join('[- ]*')
 const variant=normalizedLabel(s).match(new RegExp('(?:^|[^a-z0-9])'+code+' +(?:edition +)?(plus|pro|max|mini|ultra|[a-z])(?:$|[^a-z0-9])','i'))
 return variant?.[1]||''
}
function phoneVersion(s:string){
 return normalizedLabel(s.replace(/\+/g,' ')).match(/(?<![a-z])(?:ultra|plus|fe|edge)(?![a-z])/i)?.[0]||''
}
export function equipmentMatches(q:string,title:string){
 if(!modelSearch(q)||typeof title!=='string'||!title.trim()||title.length>240||privateQuery(title))return false
 const requested=requestedPart(q,title)
 if(requested===false)return false
 if(!requested&&accessoryIntent(q,title)){
   const inferred=modelSection(q)
   if(!inferred||equipmentCategory(title)!==inferred||accessoryIntent(inferred,title))return false
 }
 if(footwearQuery(q))return footwearMatches(q,title)
 const s=normalizeModelQuery(clean(q)),t=normalizeModelQuery(clean(title)),k=compact(t)
 if(exclude(t)||nonDeviceIntent(t)||/과학실험|실험키트|만들기키트|조립키트|장난감용/.test(k))return false
 if(requested)return true
 const label=classify(s),found=classify(t),maker=brand(s),family=line(s)
 if(label?.name==='휴대폰'&&/(?:클리어|범퍼|투명|강화유리)$/.test(k)&&!/(자급제|[0-9](gb|tb))/.test(k))return false
 if(label&&accessoryIntent(label.name,t)&&!accessoryIntent(label.name,s))return false
 // A nickname can route a search, but an unbranded title that never even
 // names a mouse (e.g. a car called Viper) is not a device listing.
 if(found?.name==='마우스'&&!found.raw&&brand(t)?.name!==mouseLine(t)?.maker)return false
 // Most console-named listings are titles and peripherals. Require
 // hardware evidence even on a category card and keep editions distinct.
 if(found?.parents.includes('게임기')&&found.name!=='VR헤드셋'){
   if(!/본체|게임기|콘솔|디스크에디션|디지털에디션|console|(?:cfi|hac|heg|hdh)\d{3}/.test(k))return false
   if(label?.name==='플레이스테이션'&&/플레이스테이션 [45]/.test(s)){
     const edition=(v:string)=>normalizedLabel(v).replace('슬림','slim').match(/플레이스테이션 [45]\s*(pro|slim)/i)?.[1]||''
     if(edition(s)!==edition(t))return false
   }
 }
 if(found&&['SSD','하드디스크','그래픽카드','메인보드','외장SSD'].includes(found.name)&&
    /노트북|데스크탑|데스크톱|조립pc|게이밍pc|laptop|desktop|notebook/.test(k))return false
 if(label?.name==='그래픽카드'){
   const gpu=(v:string)=>compact(v).match(/(?:rtx|gtx)\d{4}(?!\d)(?:ti)?(?:super)?/g)||[]
   const wanted=gpu(s),offered=new Set(gpu(t))
   if(wanted.length&&(wanted.length!==1||offered.size!==1||!offered.has(wanted[0])))return false
 }
 if(found&&['충전기','멀티탭','보조배터리'].includes(found.name)&&!label&&equipmentModel(s))return false
 if(label?.name==='빔프로젝터'&&/미니빔/.test(compact(s))&&!/미니|mini/.test(k))return false
 if(label?.name==='전동드릴'&&/무선|충전|cordless/.test(compact(s))&&!/무선|충전|cordless/.test(k))return false
 const mic=label?.name==='마이크'||found?.name==='마이크'
 if(mic&&(builtInMic.test(k)||/헤드셋|헤드폰|이어폰|headset|headphones|earbuds|earphones/.test(k)))return false
 if(label&&['아령','바벨','케틀벨'].includes(label.name)){
   const weights=(v:string)=>[...v.matchAll(/(\d+(?:\.\d+)?)\s*(kg|lbs?)\b/gi)].map(m=>Number(m[1])+m[2].toLowerCase().replace(/s$/,''))
   const asked=weights(s),offered=new Set(weights(t))
   if(asked.length&&(offered.size!==1||!offered.has(asked[0])||/\d\s*[-~–/]\s*\d/.test(t)))return false
 }
 const folded=foldingPhone(s)
 if(folded){
   const actual=foldingPhone(t)
   if(!actual||actual.en!==folded.en||found?.name!=='휴대폰')return false
   if(line(t)?.name!=='갤럭시'&&brand(t)?.name!=='삼성')return false
   // A generation search can discover separately listed editions. A
   // specified edition, capacity, colour or OEM number remains mandatory.
   if(phoneVersion(s)&&phoneVersion(s)!==phoneVersion(t))return false
   if(/(?:fold|flip|폴드|플립)[ -]*\d|^[/|,]\s*\d/i.test(actual.rest.trim())||
     /(?:ultra|plus|fe|edge|울트라|플러스|엣지)\s*[/|,]\s*(?:ultra|plus|fe|edge|울트라|플러스|엣지)/i.test(t)||
     /(?:gb|tb)\s*[/|,]\s*\d+\s*(?:gb|tb)/i.test(t))return false
 }
 const series=phoneSeries(s)
 if(series){
   const titleBrand=brand(t),titleFamily=line(t)
   if(titleBrand&&titleBrand.name!=='삼성'||titleFamily&&titleFamily.name!=='갤럭시')return false
   if(!titleFamily&&!(titleBrand&&found?.name==='휴대폰'))return false
   if(found?.name!=='휴대폰'||phoneSeries(t)!==series||phoneVersion(s)!==phoneVersion(t))return false
   if(new Set(t.toUpperCase().match(/(?<![A-Z0-9-])[SAMF]\d{2}(?![A-Z0-9])/g)).size>1)return false
   if(/(?:[SAMF]\d{2}|ultra|plus|edge|fe|울트라|엣지|플러스)\s*[/|]\s*(?:[SAMF]\d{2}|ultra|plus|edge|fe|울트라|엣지|플러스)/i.test(t))return false
   if(new Set(t.toUpperCase().match(/(?<!\d)\d+\s*(?:GB|TB)/g)?.map(x=>x.replace(/\s/g,''))).size>1&&
     /(?:GB|TB)\s*[/|,]\s*\d+\s*(?:GB|TB)/i.test(t))return false
 }
 if(found?.name==='TV'&&(new Set(t.match(/\d{2,3}\s*인치/g))).size>1)return false
 if(label&&(!found||!sameGroup(label,found))||!series&&!folded&&(maker&&brand(t)?.name!==maker.name||family&&line(t)?.name!==family.name))return false
 const id=equipmentModel(folded?.rest??s)
 // A V-series label and an SV manufacturer identifier can coexist. Two
 // incompatible V numbers typically describe a shared replacement part.
 const vacuumFamily=(v:string)=>v.toUpperCase().match(/(?<![A-Z0-9])V\d{1,2}S?(?![A-Z0-9])/g)||[]
 const requestedVacuum=label?.name==='청소기'&&vacuumFamily(s)[0]
 if(requestedVacuum){
   const series=new Set(vacuumFamily(t))
   if(series.size!==1||!series.has(requestedVacuum)||!/청소기|vacuum/i.test(t))return false
   if(/(?:^|\s)(?:헤드|롤러|모터|먼지통|트리거|교체품|부속|툴)(?:\s|$)/.test(t))return false
 }
 if(id&&(!models(t).includes(id)||mic&&(equipmentModel(t)!==id||micVersion(s,id)!==micVersion(t,id))))return false
 const peripheral=found?.name==='마우스'||found?.name==='키보드'
 if(peripheral&&id&&(equipmentModel(t)!==id||micVersion(s,id)!==micVersion(t,id)))return false
 // A brand alone needs evidence of an actual device or an identifying model.
 if(!found&&!equipmentModel(t))return false
 let words=folded?.rest??s
 const want=found?.name==='마우스'?mouseLine(s):undefined
 if(want){
   const got=mouseLine(t)
   if(!got||got.series!==want.series||brand(t)?.name!==want.maker)return false
   if(want.series==='SUPERLIGHT'&&/(?:g\d{3,4})xsuperlight/.test(k))return false
   const extra=mouseLine(t.replace(got.raw,' '))
   if(extra&&(extra.series!==got.series||extra.generation&&got.generation&&extra.generation!==got.generation||
     extra.kind&&got.kind&&extra.kind!==got.kind))return false
   if(want.generation&&want.generation!==got.generation)return false
   if(want.kind&&want.kind!==got.kind)return false
   // Numbered Logitech variants 2, 2c, 2 DEX and 2 SE are different.
   // A family search without a number may surface each separately.
   if(want.maker==='로지텍'&&want.generation&&want.kind!==got.kind)return false
   words=words.replace(want.raw,' ')
 }
 for(const alias of [label,maker,family])if(alias)words=words.replace(alias.raw,' ')
 if(id)words=words.replace(new RegExp('(?<![a-z0-9])'+[...id].join('[- ]*')+'(?![a-z0-9])','i'),' ')
 if(mic)words=micAttributes(words)
 if(peripheral)words=peripheralWords(words)
 const normalized=normalizedLabel(peripheral?peripheralWords(t):t)
 const target=compact(mic?normalizedLabel(micAttributes(t)):normalized)
 const dimensions=normalized.replace(/(\d)\s+(?=kg|gb|tb|inch|l\b|hz)/gi,'$1')
 if(!series&&(family?.name==='아이폰'||family?.name==='갤럭시')){
   const variation=(v:string)=>normalizedLabel(v).replace(/pro\s+max/gi,'promax').match(/promax|pro|ultra|plus|mini/i)?.[0]
   const asked=variation(q)
   if(asked&&asked!==variation(t))return false
 }
 const wanted=normalizedLabel(words).replace(/(\d)(?=pro|plus|mini|ultra)/ig,'$1 ').replace(/(?:^|\s)(?:판매|도매|도매가|구매|단품|본체|1개|1대)(?=\s|$)/g,' ')
 for(const word of wanted.split(/[\s,()]+/).filter(Boolean)){
   const token=compact(word)
   if(!token)continue
   // Bluetooth itself is evidence of a wireless connection. Do not infer
   // Bluetooth support from a generic wireless or USB receiver label.
   if(peripheral&&token==='wireless'&&/bluetooth/.test(target))continue
   if(!target.includes(token))return false
   if(/\d/.test(token)&&!new RegExp((/^\d/.test(token)?'(?<![\\d.])':'')+token.replace(/[.*+?^$()|[\]\\]/g,'\\$&')+(/\d$/.test(token)?'(?![\\d.])':'')).test(dimensions.replace(/([a-z])-(?=[a-z0-9])/ig,'$1')))return false
 }
 return true
}

export function equipmentKey(title:string){
 if(typeof title!=='string'||!title.trim())return ''
 // Retain details, punctuation and option order. Even an identical model
 // code can be sold with different storage, installation or colour.
 return JSON.stringify([equipmentModel(title),clean(title).toLowerCase().replace(/\s*-\s*/g,'-')])
}
export function equipmentHints(s:string):string[]{
 if(typeof s!=='string'||s.length>55||(s.length===1?!/^[가-힣a-z]$/i.test(s):!safe(s)))return []
 const k=compact(s)
 if(!k)return []
 const normalized=normalizeModelQuery(clean(s))
 if(/^(?:로지텍|logitech)?(?:지슈스|지슈라)$/.test(k)){
   const names=['로지텍 G PRO X SUPERLIGHT 2','로지텍 G PRO X2 SUPERSTRIKE']
   return k.endsWith('지슈스')?names.reverse():names
 }
 if(/^S\d{2}(?:\s*(?:휴대폰|스마트폰|핸드폰))?$/i.test(normalized)){
   const model='갤럭시 '+normalized.slice(0,3)
   return [model,model+' 자급제']
 }
 const parent=category(s)
 const peripheral=parent?.name==='마우스'||parent?.name==='키보드'?parent.name:''
 if(peripheral){
   const maker=brand(s)
   const suffix=compact((maker?s.replace(maker.raw,''):s).replace(parent!.raw,''))
   const kind=({wireless:'무선',무선:'무선',게이밍:'게이밍',gaming:'게이밍',블루투스:'블루투스',bluetooth:'블루투스'} as Record<string,string>)[suffix]
   if(!suffix||kind){
     const prefix=maker?maker.name+' ':'',subject=(kind?kind+' ':'')+peripheral
     const terms=['무선','블루투스','게이밍',peripheral==='마우스'?'버티컬':'기계식','무소음']
       .filter(a=>a!==kind&&!(kind==='블루투스'&&a==='무선'))
       .map(a=>prefix+(kind?kind+' ':'')+a+' '+peripheral)
     if(!maker)terms.unshift('로지텍 '+subject)
     return terms.slice(0,5)
   }
 }
 if(k==='로지텍'||k==='logitech')return ['로지텍 마우스','로지텍 무선 마우스','로지텍 키보드','로지텍 게이밍 마우스','로지텍 웹캠']
 const audio=audioBrand(s)
 if(audio||parent?.name==='마이크'){
   const maker=brand(s)
   const rest=compact(maker?s.replace(maker.raw,''):s)
   if(!rest||parent?.name==='마이크'&&rest===compact(parent.raw)){
     const prefix=maker?maker.name+' ':''
       return ['마이크','탁상용 마이크','USB 마이크','무선 마이크','콘덴서 마이크','다이나믹 마이크']
       .map(v=>prefix+v).filter(v=>compact(v)!==k)
   }
   if(parent?.name==='마이크'&&rest==='usb'+compact(parent.raw))return [(maker?maker.name+' ':'')+'USB 마이크'].filter(v=>compact(v)!==k)
 }
 const rows=parent&&compact(parent.raw)===k?categories.filter(g=>g.parents.includes(parent.name)):[]
 const alternatives=parent&&compact(parent.raw)===k?parent.aliases.filter(a=>/[가-힣]/.test(a)):[]
 const found=[...categories,...makers,...lines].filter(g=>g.aliases.some(a=>compact(a).startsWith(k)))
 return [...new Set([...rows.map(g=>g.name),...found.map(g=>g.name),...alternatives])].filter(a=>compact(a)!==k).slice(0,5)
}
export function equipmentEnglish(s:string){
 if(!isEquipment(s))return s
 let words=normalizeModelQuery(clean(s))
 const series=phoneSeries(words)
 if(series&&!line(words))words=words.replace(series,'Galaxy '+series)
 const family=line(words),label=micLabel(words)||category(words),maker=brand(words)
 for(const match of [family,label,maker]){
   const alias=match?.aliases.find(a=>/^[a-z ]+$/i.test(a))
   if(match&&alias)words=words.replace(match.raw,' '+alias+' ')
 }
 if(label?.name==='마이크')words=micAttributes(words)
 return clean(words.replace(/블루투스/g,' bluetooth ').replace(/(\d+)\s*인치/g,'$1 inch').replace(/무선/g,'cordless ').replace(/유선/g,'corded ')
   .replace(/스마트/g,'smart ').replace(/자급제/g,' unlocked ').replace(/프로맥스/g,' pro max ')
   .replace(/울트라/g,' ultra ').replace(/프로(?!젝터)/g,' pro ').replace(/플러스/g,' plus ').replace(/엣지|에지/g,' edge '))
}
