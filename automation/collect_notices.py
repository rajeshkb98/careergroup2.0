#!/usr/bin/env python3
"""Official recruitment-notice collector. Never publishes directly; writes pending_jobs.json."""
from __future__ import annotations
import base64, hashlib, json, os, re, sys, time
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urljoin, urlparse
import requests
from bs4 import BeautifulSoup

ROOT=Path(__file__).resolve().parents[1]
CFG=json.loads((ROOT/'automation'/'sources.json').read_text(encoding='utf-8'))
QUEUE=ROOT/'pending_jobs.json'
HEADERS={'User-Agent':CFG['settings'].get('user_agent','CareerGroup2Monitor/1.0'),'Accept':'text/html,application/pdf,application/xml,*/*'}
TIMEOUT=int(CFG['settings'].get('request_timeout_seconds',25))
KEYWORDS=[x.lower() for x in CFG['sources'][0].get('link_keywords',[]) ] if CFG.get('sources') else []


def norm(s): return re.sub(r'\s+',' ',str(s or '')).strip()
def digest(s): return hashlib.sha256(s.encode('utf-8','ignore')).hexdigest()[:20]
def same_domain(a,b): return urlparse(a).netloc.lower().removeprefix('www.')==urlparse(b).netloc.lower().removeprefix('www.')
def fetch(url):
    r=requests.get(url,headers=HEADERS,timeout=TIMEOUT,allow_redirects=True)
    r.raise_for_status()
    if len(r.content)>18*1024*1024: raise ValueError('Response exceeds 18 MB safety limit')
    return r

def extract_pdf(data):
    try:
        import fitz
        doc=fitz.open(stream=data,filetype='pdf')
        return '\n'.join(p.get_text('text') for p in doc)[:int(CFG['settings'].get('max_notice_chars',45000))]
    except Exception as e: return '[PDF text extraction unavailable: '+str(e)[:180]+']'

def extract_page(data,content_type,url):
    if 'pdf' in content_type.lower() or url.lower().split('?')[0].endswith('.pdf'):
        return extract_pdf(data)
    soup=BeautifulSoup(data,'html.parser')
    for node in soup(['script','style','nav','footer','header','noscript']): node.decompose()
    return norm(soup.get_text(' ',strip=True))[:int(CFG['settings'].get('max_notice_chars',45000))]

def ai_extract(text,source_name,notice_url,scope):
    key=os.getenv('OPENAI_API_KEY')
    if not key or not CFG['settings'].get('ai_extraction_enabled',True): return None
    schema={"type":"object","properties":{
      "title":{"type":"string"},"org":{"type":"string"},"category":{"type":"string","enum":["job","admit","result","answer","syllabus","admission"]},
      "state":{"type":"string"},"startDate":{"type":"string"},"lastDate":{"type":"string"},"vacancies":{"type":"string"},
      "fee":{"type":"string"},"salary":{"type":"string"},"description":{"type":"string"},"qualification":{"type":"string"},
      "ageNote":{"type":"string"},"selection":{"type":"string"},"applyLink":{"type":"string"},"notifLink":{"type":"string"},
      "officialSite":{"type":"string"},"confidence":{"type":"number"},"uncertainFields":{"type":"array","items":{"type":"string"}}
    },"required":["title","org","category","state","startDate","lastDate","vacancies","fee","salary","description","qualification","ageNote","selection","applyLink","notifLink","officialSite","confidence","uncertainFields"],"additionalProperties":False}
    prompt=("Extract facts from this official recruitment notice only. Do not infer missing dates, fees, age, vacancies, eligibility or links. "
      "Use ISO YYYY-MM-DD only when explicitly stated and unambiguous; otherwise empty string. Use category job unless it is clearly admit/result/answer/syllabus/admission. "
      "State must be All India, Madhya Pradesh, another named state, or empty. Keep description concise. Put every missing or ambiguous field in uncertainFields. "
      f"Source authority: {source_name}; scope hint: {scope}; notice URL: {notice_url}.\n\nNOTICE TEXT:\n{text[:36000]}")
    body={"model":os.getenv('OPENAI_MODEL',CFG['settings'].get('openai_model','gpt-4.1-mini')),
      "messages":[{"role":"system","content":"You extract structured recruitment facts conservatively. Never invent facts."},{"role":"user","content":prompt}],
      "response_format":{"type":"json_schema","json_schema":{"name":"recruitment_notice","strict":True,"schema":schema}},"temperature":0}
    try:
      r=requests.post('https://api.openai.com/v1/chat/completions',headers={'Authorization':'Bearer '+key,'Content-Type':'application/json'},json=body,timeout=60)
      r.raise_for_status(); return json.loads(r.json()['choices'][0]['message']['content'])
    except Exception as e:
      print(f'  AI extraction unavailable: {e}',file=sys.stderr); return None

def fallback_extract(text,source_name,notice_url,scope):
    # Conservative fallback: only extracts a likely heading and explicitly written dates/counts.
    title=''
    for line in re.split(r'[\n.!?]',text):
      line=norm(line)
      if 12<=len(line)<=180 and re.search(r'recruit|vacan|post|bharti|भर्ती|notification|advertisement',line,re.I): title=line; break
    if not title: title=f'Notice detected: {source_name}'
    dates=re.findall(r'\b(\d{1,2}[/-]\d{1,2}[/-]\d{4})\b',text)
    iso=[]
    from datetime import datetime
    for d in dates[:8]:
      for fmt in ('%d/%m/%Y','%d-%m-%Y','%m/%d/%Y'):
       try:
        v=datetime.strptime(d,fmt).date().isoformat()
        if v not in iso: iso.append(v)
        break
       except ValueError: pass
    m=re.search(r'(?i)(?:total\s+)?vacanc(?:y|ies|ies)|posts?\s*[:=-]?\s*([\d,]+)',text)
    count=''
    if m:
      candidate=m.group(1) if m.lastindex else ''
      if candidate and candidate.replace(',','').isdigit(): count=candidate
    return {'title':title,'org':source_name,'category':'job','state':'Madhya Pradesh' if scope=='mp' else ('All India' if scope=='india' else ''),
      'startDate':iso[0] if len(iso)>1 else '', 'lastDate':iso[-1] if len(iso)>1 else '', 'vacancies':count,'fee':'','salary':'',
      'description':text[:1200],'qualification':'','ageNote':'','selection':'','applyLink':'','notifLink':notice_url,'officialSite':'','confidence':0.15,
      'uncertainFields':['AI extraction not configured; all extracted fields require verification']}

def make_draft(ex,source,notice_url,source_url,notice_hash):
    now=int(time.time()*1000)
    title=norm(ex.get('title')) or f"Recruitment notice from {source['name']}"
    org=norm(ex.get('org')) or source['name']
    state=norm(ex.get('state')) or ('Madhya Pradesh' if source.get('scope')=='mp' else ('All India' if source.get('scope')=='india' else ''))
    return {'id':'auto-'+notice_hash,'title':title,'org':org,'category':ex.get('category') if ex.get('category') in ['job','admit','result','answer','syllabus','admission'] else 'job',
      'parentId':'','status':'draft','archived':False,'featured':False,'state':state,'startDate':norm(ex.get('startDate')),'lastDate':norm(ex.get('lastDate')),
      'fee':norm(ex.get('fee')),'fees':{},'salary':norm(ex.get('salary')),'description':norm(ex.get('description')),'howto':'','selection':norm(ex.get('selection')),
      'applyLink':norm(ex.get('applyLink')),'notifLink':norm(ex.get('notifLink')) or notice_url,'notifLinkHi':'','officialSite':norm(ex.get('officialSite')) or source_url,
      'dates':[],'posts':[],'createdAt':now,'updatedAt':now,'posted':datetime.now(timezone.utc).date().isoformat(),'ageNote':norm(ex.get('ageNote')),'ageAsOn':'',
      'admitDate':'','examDate':'','slipLink':'','stage':'','resultDate':'','cutoffLink':'','keyType':'','objStart':'','examName':'','pattern':'','courseLevel':'','session':'',
      'focusKw':title,'seoTitle':title[:60],'slug':re.sub(r'[^a-z0-9]+','-',title.lower()).strip('-')[:90],
      'metaDesc':(norm(ex.get('description')) or title)[:157],
      'automationMeta':{'source':source['name'],'sourceUrl':source_url,'noticeUrl':notice_url,'noticeHash':notice_hash,'scope':source.get('scope'),
        'confidence':ex.get('confidence',0),'uncertainFields':ex.get('uncertainFields',[]),'vacanciesExtracted':norm(ex.get('vacancies')),'qualificationExtracted':norm(ex.get('qualification'))}}

def main():
    try: queue=json.loads(QUEUE.read_text(encoding='utf-8'))
    except Exception: queue=[]
    if not isinstance(queue,list): queue=[]
    known_urls={x.get('noticeUrl') for x in queue if x.get('noticeUrl')}
    known_hashes={x.get('noticeHash') for x in queue if x.get('noticeHash')}
    # Published jobs are also checked to avoid re-queueing existing notice links.
    try: existing=json.loads((ROOT/'jobs.json').read_text(encoding='utf-8'))
    except Exception: existing=[]
    published_urls={j.get('notifLink') for j in existing if isinstance(j,dict)} | {j.get('applyLink') for j in existing if isinstance(j,dict)}
    new_count=0; checked=0
    for source in CFG.get('sources',[]):
      if not source.get('enabled',True): continue
      try:
        response=fetch(source['url']); soup=BeautifulSoup(response.content,'html.parser')
        candidates=[]
        for a in soup.find_all('a',href=True):
          href=urljoin(response.url,a['href']); label=norm(a.get_text(' ',strip=True) or a.get('title') or a.get('aria-label'))
          combined=(label+' '+href).lower()
          if not href.startswith(('http://','https://')) or not same_domain(response.url,href): continue
          if any(k in combined for k in source.get('link_keywords',KEYWORDS)):
            if href not in [x[0] for x in candidates]: candidates.append((href,label))
        # If a source has no obvious links, do not turn the homepage into a fake job.
        for notice_url,label in candidates[:int(CFG['settings'].get('max_links_per_source',18))]:
          if notice_url in known_urls or notice_url in published_urls: continue
          checked+=1
          try:
            doc=fetch(notice_url); text=extract_page(doc.content,doc.headers.get('Content-Type',''),doc.url)
            if len(text)<100: continue
            notice_hash=digest(notice_url+'|'+text[:12000])
            if notice_hash in known_hashes: continue
            ex=ai_extract(text,source['name'],doc.url,source.get('scope','')) or fallback_extract(text,source['name'],doc.url,source.get('scope',''))
            # Ignore non-recruitment links with no recruitment context.
            if not re.search(r'recruit|vacan|advertisement|application|admit card|result|answer key|भर्ती|विज्ञापन|आवेदन', (label+' '+text[:5000]), re.I): continue
            draft=make_draft(ex,source,doc.url,response.url,notice_hash)
            queue.append({'id':notice_hash,'sourceName':source['name'],'sourceScope':source.get('scope',''),'sourceUrl':response.url,'noticeUrl':doc.url,
              'noticeHash':notice_hash,'linkText':label,'collectedAt':datetime.now(timezone.utc).isoformat(),'status':'pending','draft':draft,
              'noticeText':text[:int(CFG['settings'].get('max_notice_chars',45000))]})
            known_urls.add(doc.url); known_hashes.add(notice_hash); new_count+=1
            print(f"  queued: {draft['title']}")
          except Exception as e: print(f'  notice error {notice_url}: {e}',file=sys.stderr)
          time.sleep(0.7)
        print(f"{source['name']}: {len(candidates)} matching links")
      except Exception as e: print(f"SOURCE ERROR {source.get('name')}: {e}",file=sys.stderr)
      time.sleep(1.0)
    queue=queue[-int(CFG['settings'].get('max_pending_items',1500)):]
    QUEUE.write_text(json.dumps(queue,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
    print(f'Checked {checked} notices; added {new_count} pending item(s). No jobs were published.')
if __name__=='__main__': main()
