"""Ajoute classes.dex à l'APK et aligne les entrées stockées sur 4 octets."""
import sys,zipfile,struct
src,dex,dst=sys.argv[1:4]
zin=zipfile.ZipFile(src)
with open(dst,'wb') as f:
    zout=zipfile.ZipFile(f,'w')
    items=[(i,zin.read(i.filename)) for i in zin.infolist()]
    di=zipfile.ZipInfo('classes.dex',(2026,1,1,0,0,0));di.compress_type=zipfile.ZIP_DEFLATED
    items.append((di,open(dex,'rb').read()))
    for info,data in items:
        ni=zipfile.ZipInfo(info.filename,info.date_time);ni.compress_type=info.compress_type;ni.external_attr=info.external_attr
        if ni.compress_type==zipfile.ZIP_STORED:
            off=f.tell()+30+len(ni.filename.encode())
            pad=(4-(off+6)%4)%4
            ni.extra=struct.pack('<HH',0xD935,2+pad)+struct.pack('<H',4)+b'\0'*pad
        zout.writestr(ni,data)
    zout.close()
