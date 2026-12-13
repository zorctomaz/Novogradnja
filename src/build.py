import json,sys
d=json.load(open(sys.argv[1])); plan=json.load(open(sys.argv[2]))
o=dict(bld=d['bld'],roads=d['roads'],grid=d['grid'],parcel=d['parcel'],zone=d['zone'],floor=d['floor'],az=d['az'],vaz=d['vaz'],hmin=plan['stats']['hmin'],hmax=plan['stats']['hmax'],plan=plan)
s=open(sys.argv[3]).read(); assert '/*DATA*/null' in s
open(sys.argv[4],'w').write(s.replace('/*DATA*/null',json.dumps(o,ensure_ascii=False,separators=(',',':'))))
