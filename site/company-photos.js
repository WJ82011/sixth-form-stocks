// Each group shares an illustrative industry or product photograph.
const deskPhotos = new Map();
for (const [file, subject, id, tickers] of [
  ["code", "Software development", "1461749280684-dccba630e2f6", "ACN CRM DDOG INTU NOW PLTR APP BILL DUOL FICO GTLB HUBS IOT MTCH SOUN TEAM TTD VEEV WDAY ZETA"],
  ["design", "Digital design", "1561070791-2526d30994b5", "ADBE PINS ETSY"],
  ["servers", "Data centre racks", "1558494949-ef010cbdcc31", "IBM NET ORCL SNOW ANET APLD DOCN GDDY MDB NBIS NTNX SMCI VRT DLR EQIX"],
  ["security", "Computer hardware", "1550751827-4bd374c3f58b", "CRWD PANW FTNT RBRK ZS"],
  ["microsoft", "Microsoft Windows", "1633419461186-7d40a38105ec", "MSFT"],
  ["google", "Google", "1573804633927-bfcbcd909acd", "GOOGL"],
  ["amazon", "Amazon shopping", "1523474253046-8cd2748b5fd2", "AMZN"],
  ["lab", "Laboratory research", "1579165466741-7f35e4755660", "ABBV AMGN GILD REGN VRTX BMRN BNTX MRNA RXRX TEM"],
  ["chem", "Sample testing", "1532187863486-abf9dbad1b69", "ABT DHR TMO APD DD DOW LIN ECL NTRA"],
  ["pills", "Pharmaceuticals", "1584308666744-24d5c474f2ae", "BMY CVS JNJ LLY MRK PFE COR HIMS MCK"],
  ["hospital", "Patient care", "1519494026892-80bbd2d6fd0d", "ELV ISRG UNH BSX CI EW HCA HUM MOH SYK ZBH WELL HR"],
  ["chip", "Integrated circuits", "1518770660439-4636190af475", "ADI AMD ARM AVGO INTC MU NXPI ON QCOM TSM TXN ALAB CLS CRDO MCHP MRVL"],
  ["industrial", "Precision manufacturing", "1581091226825-a6a2a5aee158", "AMAT ASML KLAC LRCX COHR GLW IONQ LITE ITW PH GE HON EMR"],
  ["gpu", "Graphics hardware", "1591488320449-011701bb6704", "NVDA"],
  ["build", "Design and engineering", "1503387762-592deb58ef4e", "CDNS SNPS"],
  ["nuclear", "Power transmission", "1473341304170-971dccb5ac1e", "AEP D DUK ED EXC SO SRE WEC XEL ETR OKLO SMR VST CEG NRG ETN"],
  ["wind", "Wind power", "1466611653911-95081537e5b7", "NEE GEV"],
  ["solar", "Solar generation", "1509391366360-2e959784a276", "ENPH FSLR"],
  ["finance", "Financial markets", "1611974789855-9c2a0a7236a3", "BLK BRK.B GS HOOD MS SCHW APO BX CBOE CME ICE KKR MCO MSCI SPGI STT"],
  ["bank", "Commercial banking", "1486406146926-c627a92ad1ab", "BAC C CFG JPM PNC RF TFC USB WFC NU SOFI"],
  ["card", "Digital payments", "1563013544-824ae1b704d3", "AXP MA PYPL V"],
  ["payment", "Insurance services", "1556742049-0cfed4f6a45d", "AIG ALL PGR PRU AON CB MET TRV"],
  ["crypto", "Bitcoin", "1518546305927-5a555bb7020d", "COIN CIFR CLSK CORZ HUT IREN MARA MSTR RIOT WULF"],
  ["hospitality", "Short stays", "1560448204-e02f11c3d0e2", "ABNB BKNG"],
  ["delivery", "Food delivery", "1526367790999-0150786686a2", "DASH GRAB"],
  ["movie", "Cinema", "1489599849927-2ee91cede3ba", "DIS PARA"],
  ["network", "Internet connectivity", "1451187580459-43490279c0fa", "META RDDT BIDU CHTR CIEN CMCSA T TMUS VZ AMT CCI"],
  ["social", "Netflix streaming", "1611162617474-5b21e879e113", "NFLX"],
  ["music", "Recorded music", "1511379938547-c1f69419868d", "SPOT SIRI"],
  ["concert", "Live events", "1501386761578-eac5c94b800a", "LYV"],
  ["taxi", "Urban travel", "1449965408869-eaa3f722e40d", "UBER"],
  ["mobile", "Mobile apps", "1511707171634-5f897ff02aa9", "SNAP"],
  ["tv", "Television", "1593784991095-a205069470b6", "FOX"],
  ["shop", "Retail checkout", "1556742044-3c52d6e88c62", "SHOP TOST"],
  ["cart", "Grocery retail", "1542838132-92c53300491e", "COST WMT TGT CART KHC GIS PG CL KMB MDLZ MO PM STZ PEP CELH"],
  ["fashion", "Retail and apparel", "1441986300917-64674bd600d8", "LULU ROST TJX SPG O"],
  ["sports", "Athletics", "1461896836934-ffe607ba8211", "ONON DKNG"],
  ["shoe", "Nike footwear", "1542291026-7eec264c27ff", "NKE"],
  ["coffee", "Coffee beans", "1447933601403-0c6688de566e", "BROS SBUX"],
  ["pizza", "Pizza delivery", "1513104890138-7c749659a591", "DPZ"],
  ["food", "Restaurant dining", "1552566626-52f8b828add9", "CAVA CMG WING"],
  ["burger", "Fast food", "1568901346375-23c9450c58cd", "MCD YUM"],
  ["hotel", "Resort accommodation", "1566073771259-6a8506099945", "HLT MAR"],
  ["cruise", "Passenger ships", "1548574505-5e239809ee19", "RCL VIK"],
  ["warehouse", "Warehousing and distribution", "1586528116311-ad8dd3c8310d", "PLD PSA CPNG EBAY JD MELI PDD SE FDX UPS"],
  ["vegas", "Las Vegas", "1605833556294-ea5c7a74f57d", "LVS MGM WYNN VICI"],
  ["tools", "Home improvement", "1530124566582-a618bc2615dc", "HD LOW"],
  ["cosmetics", "Beauty products", "1596462502278-27bfdc403348", "EL"],
  ["candy", "Chocolate", "1511381939415-e44015466834", "HSY"],
  ["drink", "Coca-Cola", "1554866585-cd94860890b7", "KO"],
  ["plane", "Aviation", "1436491865332-7a61a109cc05", "BA FTAI RTX"],
  ["space", "Aerospace and satellite systems", "1446776811953-b23d57bd21aa", "GD LMT NOC LDOS PL ASTS"],
  ["rocket", "Space launch industry", "1517976487492-5750f3195933", "RKLB"],
  ["truck", "Road freight", "1519003722824-194d4455a60c", "PCAR"],
  ["rail", "Rail freight", "1474487548417-781cb71495f3", "CSX UNP"],
  ["oil", "Industrial processing", "1516937941344-00b4e0337589", "COP CVX EOG LNG MPC OXY PSX SLB VLO XOM"],
  ["metal", "Metalworking", "1504917595217-d4dc5ebe6122", "FCX NUE"],
  ["gold", "Gold bullion", "1610375461246-83df859d849d", "NEM"],
  ["construction", "Construction and infrastructure", "1504307651254-35680f356dfd", "CAT FIX WM SHW"],
  ["agri", "Agriculture", "1500382017468-9049fed747ef", "DE"],
  ["water", "Water", "1518837695005-2083093ee35b", "AWK"],
  ["tesla", "Tesla on the road", "1560958089-b8a1929cea89", "TSLA"],
  ["ev", "Electric vehicle charging", "1593941707882-a5bba14938c7", "LCID RIVN LI NIO XPEV"],
  ["cars", "Passenger vehicles", "1492144534655-ae79c964c9d7", "F GM HMC TM"],
  ["gaming", "Video games", "1493711662062-fa541adb3fc8", "RBLX SONY TTWO U"],
  ["wood", "Home furnishings", "1533090161767-e6ffed986c88", "W"]
]) {
  for (const ticker of tickers.split(' ')) {
    deskPhotos.set(ticker, {
      src: '/company-photos/' + file + '.webp',
      subject,
      credit: 'Unsplash',
      source: 'https://images.unsplash.com/photo-' + id
    });
  }
}
deskPhotos.set('AAPL', {
  src: '/apple-park.jpg',
  width: 1280,
  subject: 'Apple Park, Cupertino',
  credit: 'Daniel L. Lu / Wikimedia Commons',
  source: 'https://commons.wikimedia.org/wiki/File:Aerial_view_of_Apple_Park_dllu.jpg'
});

function loadCompanyImage(image, photo, sizes) {
  const compact = '/company-photos/compact/' + photo.src.split('/').pop().replace('.jpg','.webp');
  image.onerror = () => {
    if (image.hasAttribute('srcset')) {
      image.removeAttribute('srcset');
      image.src = photo.src;
    } else {
      image.closest('#campus, .story-photo')?.setAttribute('hidden', '');
    }
  };
  image.decoding = 'async';
  image.sizes = sizes;
  image.srcset = compact + ' 640w, ' + photo.src + ' ' + (photo.width || 1200) + 'w';
  image.src = photo.src;
}

function showDeskPhoto(stock) {
  const figure = document.getElementById('campus');
  const photo = deskPhotos.get(stock.symbol);
  figure.hidden = !photo;
  document.getElementById('name').classList.toggle('long-name', stock.name.length > 8);
  if (!photo) return;
  const image = new Image();
  image.alt = photo.subject;
  image.width = 1200;
  image.height = 800;
  image.fetchPriority = 'high';
  const caption = document.createElement('figcaption');
  const link = document.createElement('a');
  link.href = photo.source;
  link.textContent = photo.credit;
  caption.append(photo.subject, link);
  figure.replaceChildren(image, caption);
  loadCompanyImage(image, photo, '(max-width: 800px) 92vw, 57vw');
}
