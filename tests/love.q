[out:json][timeout:20];(
    node(around:1500,48.8584,2.2945)[tourism=viewpoint];nwr(around:1500,48.8584,2.2945)[leisure=garden][name];nwr(around:1500,48.8584,2.2945)["garden:type"=rose];
    node(around:1500,48.8584,2.2945)[amenity=fountain][name];node(around:1500,48.8584,2.2945)[natural=waterfall];node(around:1500,48.8584,2.2945)[tourism=picnic_site];
    nwr(around:1500,48.8584,2.2945)[man_made~"^(pier|lighthouse)$"];way(around:1500,48.8584,2.2945)[bridge][highway~"^(footway|pedestrian)$"][name];nwr(around:1500,48.8584,2.2945)[love_locks=yes];
    node(around:1500,48.8584,2.2945)[shop~"^(pastry|chocolate|confectionery|tea|florist|books)$"][name][!brand][!"brand:wikidata"];node(around:1500,48.8584,2.2945)[amenity=ice_cream][name][!brand][!"brand:wikidata"];
    node(around:1500,48.8584,2.2945)[amenity=cafe][cuisine~"tea|crepe|ice_cream"][name][!brand][!"brand:wikidata"];nwr(around:1500,48.8584,2.2945)[attraction=carousel];nwr(around:1500,48.8584,2.2945)[natural=beach][name];
    node(around:1500,48.8584,2.2945)[leisure=bird_hide];nwr(around:1500,48.8584,2.2945)[place=islet][name];nwr(around:1500,48.8584,2.2945)[name~"amoureux|amour|baiser|cadenas",i][~"^(tourism|historic|leisure|natural|amenity|man_made|highway)$"~"."];
  );out center tags 400;