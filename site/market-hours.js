/* Exchange schedule, not streaming proof. Published NYSE/Nasdaq calendars + 23/5 overnight
   for Nasdaq and NYSE Arca (from 2026-12-06). America/New_York only. Special closures can
   occur without warning. Finnhub feed status is separate from these labels.
   https://www.nyse.com/trade/hours-calendars
   https://nasdaqtrader.com/Trader.aspx?id=Calendar
   https://www.nasdaq.com/23-5-trading
   https://www.nyse.com/publicdocs/nyse/NYSE_Extended_Hours_Trading_FAQ.pdf */
(function(root){
  'use strict';
  const US_CLOSED={
    2026:['01-01','01-19','02-16','04-03','05-25','06-19','07-03','09-07','11-26','12-25'],
    2027:['01-01','01-18','02-15','03-26','05-31','06-18','07-05','09-06','11-25','12-24'],
    2028:['01-17','02-21','04-14','05-29','06-19','07-04','09-04','11-23','12-25']
  };
  const US_EARLY={2026:['11-27','12-24'],2027:['11-26'],2028:['07-03','11-24']};
  // 23/5 overnight sessions began Sunday 2026-12-06 21:00 America/New_York.
  const TWENTY_THREE_FIVE_START_MS=Date.parse('2026-12-07T02:00:00Z');
  const TWENTY_THREE_FIVE=new Set(['Nasdaq','NYSE Arca']);
  const ET_FORMAT=new Intl.DateTimeFormat('en-US',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit',weekday:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
  function usTicker(symbol){
    const s=String(symbol||'').toUpperCase();
    // Exchange-prefixed, non-US suffix, currencies, and crypto cannot be safely
    // assigned NYSE/Nasdaq hours from their ticker alone.
    if(/[:\-_]/.test(s)||/\.(?:L|TO|V|PA|DE|MI|AS|SW|HK|T|AX|SS|SZ|KS|KQ|ST|OL|CO|HE|BR|WA|MC|LS|TA|SI|NS|BO)$/.test(s))return false;
    return /^[A-Z]{1,5}(?:\.[AB])?$/.test(s);
  }
  function resolveVenue(symbol,hint){
    if(hint)return String(hint);
    const sym=String(symbol||'').toUpperCase();
    const row=(typeof DIRECTORY_BY_SYMBOL!=='undefined'&&DIRECTORY_BY_SYMBOL)?DIRECTORY_BY_SYMBOL[sym]:null;
    return row&&row.exchange?String(row.exchange):null;
  }
  function supportsTwentyThreeFive(exchange,atMs){
    return Boolean(exchange&&TWENTY_THREE_FIVE.has(exchange)&&Number(atMs)>=TWENTY_THREE_FIVE_START_MS);
  }
  function etParts(date){
    const p={};for(const part of ET_FORMAT.formatToParts(date)){if(part.type!=='literal')p[part.type]=part.value}
    return {
      year:Number(p.year),
      md:p.month+'-'+p.day,
      weekday:p.weekday,
      minutes:Number(p.hour)*60+Number(p.minute)
    };
  }
  function nextEtCalendarDay(year,md){
    const [mm,dd]=md.split('-').map(Number);
    // Noon UTC on the ET calendar day is safely inside that civil date for US zones.
    const noon=new Date(Date.UTC(year,mm-1,dd,17,0,0));
    const next=new Date(noon.getTime()+24*60*60*1000);
    const p=etParts(next);
    return {year:p.year,md:p.md,weekday:p.weekday};
  }
  function isFullHoliday(year,md){
    return Object.hasOwn(US_CLOSED,year)&&US_CLOSED[year].includes(md);
  }
  function marketSessionFor(symbol,date=new Date(),opts={}){
    const at=date instanceof Date?date:new Date(date);
    const atMs=at.getTime();
    const exchange=resolveVenue(symbol,opts&&opts.exchange);
    const twentyThreeFive=supportsTwentyThreeFive(exchange,atMs);
    const venueLabel=exchange||'US equities';
    const scheduleNote=twentyThreeFive
      ?'Nasdaq / NYSE Arca 23/5 schedule'
      :(exchange?'Published '+exchange+' schedule':'NYSE / Nasdaq published schedule · venue not confirmed for overnight');
    const hours=twentyThreeFive
      ?'Sun 21:00–Fri 20:00 America/New_York · pause 20:00–21:00'
      :'09:30–16:00 America/New_York · extended 04:00–20:00 when offered';
    const base={
      exchange:venueLabel,
      venue:exchange,
      source:scheduleNote,
      hours,
      isSchedule:true,
      twentyThreeFive:Boolean(twentyThreeFive)
    };
    if(!usTicker(symbol))return {state:'unknown',label:'HOURS UNKNOWN',detail:'Market venue cannot be verified from this ticker. No open/closed claim is made.',isOpen:false,isSchedule:false,twentyThreeFive:false,venue:exchange||null};
    const p=etParts(at);
    if(!Object.hasOwn(US_CLOSED,p.year))return {state:'unknown',label:'HOURS UNKNOWN',detail:'A published exchange calendar is not bundled for '+p.year+'.',isOpen:false,isSchedule:false,twentyThreeFive:false,venue:exchange||null};

    const early=US_EARLY[p.year]&&US_EARLY[p.year].includes(p.md);
    const close=early?13*60:16*60;
    // Published early-close days end the late/after-hours session at 17:00 ET
    // (not 20:00). Applies to NYSE, Nasdaq, and NYSE Arca calendars alike.
    const ahEnd=early?17*60:20*60;
    const holiday=isFullHoliday(p.year,p.md);
    const nextDay=nextEtCalendarDay(p.year,p.md);
    const nextDayHoliday=isFullHoliday(nextDay.year,nextDay.md);

    // Weekend / Friday close / Sunday reopen — venue-specific overnight only.
    if(p.weekday==='Sat'){
      return {...base,state:'closed',label:'MARKET CLOSED',detail:'Weekend · US equity sessions closed through Sunday 21:00 ET reopen on 23/5 venues',isOpen:false};
    }
    if(p.weekday==='Sun'){
      if(p.minutes<21*60){
        return {...base,state:'closed',label:'MARKET CLOSED',detail:'Weekend · US equity sessions closed'+(atMs>=TWENTY_THREE_FIVE_START_MS?' until Sunday 21:00 ET reopen on 23/5 venues':''),isOpen:false};
      }
      // Sunday 21:00+ starts Monday's overnight only when Monday is a trading day.
      const monday=nextEtCalendarDay(p.year,p.md);
      if(isFullHoliday(monday.year,monday.md)){
        return {...base,state:'closed',label:'MARKET CLOSED',detail:'Monday holiday · no Sunday overnight reopen',isOpen:false};
      }
      if(twentyThreeFive)return {...base,state:'overnight',label:'OVERNIGHT',detail:'Overnight session · '+venueLabel+' · Sunday reopen 21:00 ET (separate from pre-market)',isOpen:false};
      if(atMs>=TWENTY_THREE_FIVE_START_MS&&!exchange){
        return {...base,state:'unknown',label:'HOURS UNKNOWN',detail:'Listing venue not loaded · cannot claim Overnight vs closed for Sunday evening',isOpen:false};
      }
      return {...base,state:'closed',label:'MARKET CLOSED',detail:exchange?('Weekend · '+venueLabel+' does not follow the Nasdaq/Arca 23/5 overnight schedule'):'Weekend · US equity sessions closed',isOpen:false};
    }

    // Full US holidays: daytime closed; 23/5 overnight resumes 21:00 on Mon–Thu holidays.
    if(holiday){
      if(twentyThreeFive&&p.minutes>=21*60&&!['Fri'].includes(p.weekday)){
        return {...base,state:'overnight',label:'OVERNIGHT',detail:'Overnight session · resumes 21:00 ET on this US holiday evening · '+venueLabel,isOpen:false};
      }
      return {...base,state:'closed',label:'MARKET CLOSED',detail:'US exchange holiday · regular and daytime extended sessions closed',isOpen:false};
    }

    // Regular core session.
    if(p.minutes>=9*60+30&&p.minutes<close){
      return {...base,state:'open',label:'MARKET OPEN',detail:'Scheduled regular US equity session'+(early?' · early close 13:00 ET':'')+(exchange?' · '+exchange:''),isOpen:true};
    }
    // Pre-market / Early session (all US venues that offer extended hours).
    if(p.minutes>=4*60&&p.minutes<9*60+30){
      return {...base,state:'premarket',label:'PRE-MARKET',detail:'Pre-market · 04:00–09:30 ET · separate from overnight · trade coverage depends on your data plan',isOpen:false};
    }
    // After-hours / Late session — 20:00 ET normally; 17:00 ET on early-close days
    // (e.g. Christmas Eve / day after Thanksgiving on the published calendars).
    if(p.minutes>=close&&p.minutes<ahEnd){
      return {...base,state:'afterhours',label:'AFTER-HOURS',detail:'After-hours · regular session ended'+(early?' early at 13:00 ET':' at 16:00 ET')+' · runs to '+(early?'17:00':'20:00')+' ET',isOpen:false};
    }
    // Early-close days: after 17:00 ET there is no late session and no 8–9 pm
    // maintenance window into overnight when the next calendar day is a full holiday
    // (Christmas Eve → Christmas Day). Stay closed rather than inventing Overnight.
    if(early&&p.minutes>=ahEnd&&p.minutes<21*60){
      if(nextDayHoliday){
        return {...base,state:'closed',label:'MARKET CLOSED',detail:'Early close · after-hours ended 17:00 ET · no overnight into the next US exchange holiday',isOpen:false};
      }
      if(p.weekday==='Fri'){
        return {...base,state:'closed',label:'MARKET CLOSED',detail:'Early close Friday · after-hours ended 17:00 ET · US equity week closed',isOpen:false};
      }
      // Mid-week early close with a trading day tomorrow: quiet until the 20:00–21:00
      // 23/5 pause (handled below) or overnight at 21:00 when the venue offers it.
      if(p.minutes<20*60){
        return {...base,state:'closed',label:'MARKET CLOSED',detail:'Early close · after-hours ended 17:00 ET',isOpen:false};
      }
    }
    // 20:00–21:00 industry pause (Mon–Thu on 23/5). Friday 20:00 is week end.
    // On early-close evenings before a full holiday this window stays closed (above).
    if(p.minutes>=20*60&&p.minutes<21*60){
      if(p.weekday==='Fri'){
        return {...base,state:'closed',label:'MARKET CLOSED',detail:'Friday close · US equity week ended at 20:00 ET',isOpen:false};
      }
      if(nextDayHoliday){
        return {...base,state:'closed',label:'MARKET CLOSED',detail:'No overnight session into the next US exchange holiday · closed after the late session',isOpen:false};
      }
      if(twentyThreeFive){
        return {...base,state:'sessionbreak',label:'SESSION BREAK',detail:'8–9 pm ET maintenance pause · separate from overnight · '+venueLabel,isOpen:false};
      }
      if(atMs>=TWENTY_THREE_FIVE_START_MS&&!exchange){
        return {...base,state:'unknown',label:'HOURS UNKNOWN',detail:'Listing venue not loaded · 8–9 pm ET may be a 23/5 pause or closed',isOpen:false};
      }
      return {...base,state:'closed',label:'MARKET CLOSED',detail:exchange?('Outside published '+venueLabel+' sessions · no 23/5 overnight on this venue'):'Outside published regular and extended US equity sessions',isOpen:false};
    }
    // 21:00–04:00 overnight (Sun–Thu evenings into the next morning).
    // Not every venue offers it; never invent Overnight into a full holiday
    // (e.g. Christmas Eve 21:00 ET before Christmas Day).
    if(p.minutes>=21*60||p.minutes<4*60){
      if(p.weekday==='Fri'&&p.minutes>=21*60){
        return {...base,state:'closed',label:'MARKET CLOSED',detail:'Friday close · no overnight session until Sunday 21:00 ET on 23/5 venues',isOpen:false};
      }
      if(p.minutes>=21*60&&nextDayHoliday){
        return {...base,state:'closed',label:'MARKET CLOSED',detail:'No overnight session into the next US exchange holiday'+(early?' · early-close evening ends at 17:00 ET after-hours':''),isOpen:false};
      }
      if(twentyThreeFive){
        return {...base,state:'overnight',label:'OVERNIGHT',detail:'Overnight session · 21:00–04:00 ET · '+venueLabel+' · separate from pre-market',isOpen:false};
      }
      if(atMs>=TWENTY_THREE_FIVE_START_MS&&!exchange){
        return {...base,state:'unknown',label:'HOURS UNKNOWN',detail:'Listing venue not loaded · cannot claim Overnight vs closed',isOpen:false};
      }
      return {...base,state:'closed',label:'MARKET CLOSED',detail:exchange?('Outside published '+venueLabel+' sessions · this venue does not offer Nasdaq/Arca overnight'):'Outside published regular and extended US equity sessions',isOpen:false};
    }
    return {...base,state:'closed',label:'MARKET CLOSED',detail:'Outside published regular and extended US equity sessions',isOpen:false};
  }
  root.marketSessionFor=marketSessionFor;
  root.resolveVenue=resolveVenue;
  root.supportsTwentyThreeFive=supportsTwentyThreeFive;
  if(typeof module!=='undefined'&&module.exports)module.exports={marketSessionFor,usTicker,resolveVenue,supportsTwentyThreeFive};
})(typeof globalThis==='object'?globalThis:this);
