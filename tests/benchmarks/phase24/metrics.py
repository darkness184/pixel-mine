"""Benchmark-only process counters and statistics; no runtime dependencies."""
import ctypes,ctypes.wintypes as wt,math,os,time,statistics
from pathlib import Path

def cpu_percent(delta_100ns,elapsed,logical_cpus):
 if elapsed<=0 or logical_cpus<1:raise ValueError('Invalid CPU sampling interval')
 one=delta_100ns/10_000_000/elapsed*100
 return {'oneCorePercent':one,'machinePercent':one/logical_cpus}
def percentile(values,p):
 if not values:return None
 v=sorted(values);x=(len(v)-1)*p/100;lo=math.floor(x);hi=math.ceil(x)
 return v[lo]+(v[hi]-v[lo])*(x-lo)
def summary(values):
 return {'n':len(values),'min':min(values) if values else None,'median':percentile(values,50),'p95':percentile(values,95),'max':max(values) if values else None,'mean':statistics.mean(values) if values else None}
def validate_isolation(home,socket):
 home=Path(home).resolve();name=home.parent.name
 if home.name!='home' or not name.startswith('pm-e2e-24a-') or socket!=r'\\.\pipe'+'\\'+name:raise ValueError('Refusing non-isolated profile/socket')

def reserve_output(path):
 # Atomic directory creation refuses prior evidence, including failed launches.
 Path(path).mkdir(parents=True,exist_ok=False)

class Memory(ctypes.Structure):
 _fields_=[('cb',wt.DWORD),('PageFaultCount',wt.DWORD)]+[(n,ctypes.c_size_t) for n in ['PeakWorkingSetSize','WorkingSetSize','QuotaPeakPagedPoolUsage','QuotaPagedPoolUsage','QuotaPeakNonPagedPoolUsage','QuotaNonPagedPoolUsage','PagefileUsage','PeakPagefileUsage','PrivateUsage']]
def filetime(f):return (f.dwHighDateTime<<32)|f.dwLowDateTime
class ProcessCounter:
 def __init__(self,pid):
  if os.name!='nt':raise RuntimeError('Windows counters required')
  self.pid=pid;self.k=ctypes.WinDLL('kernel32',use_last_error=True);self.p=ctypes.WinDLL('psapi',use_last_error=True)
  self.k.OpenProcess.argtypes=[wt.DWORD,wt.BOOL,wt.DWORD];self.k.OpenProcess.restype=wt.HANDLE
  self.k.GetProcessTimes.argtypes=[wt.HANDLE]+[ctypes.POINTER(wt.FILETIME)]*4
  self.p.GetProcessMemoryInfo.argtypes=[wt.HANDLE,ctypes.POINTER(Memory),wt.DWORD]
  self.k.CloseHandle.argtypes=[wt.HANDLE]
  self.handle=self.k.OpenProcess(0x1000|0x10,False,pid)
  if not self.handle:raise OSError(ctypes.get_last_error(),'OpenProcess failed')
 def read(self):
  c,e,k,u=(wt.FILETIME() for _ in range(4));m=Memory();m.cb=ctypes.sizeof(m)
  if not self.k.GetProcessTimes(self.handle,ctypes.byref(c),ctypes.byref(e),ctypes.byref(k),ctypes.byref(u)):raise OSError('GetProcessTimes failed')
  if not self.p.GetProcessMemoryInfo(self.handle,ctypes.byref(m),m.cb):raise OSError('GetProcessMemoryInfo failed')
  return {'cpu100ns':filetime(k)+filetime(u),'workingSetMiB':m.WorkingSetSize/1048576,'privateMiB':m.PrivateUsage/1048576,'pageFaultCount':m.PageFaultCount}
 def close(self):self.k.CloseHandle(self.handle)

def classify_capture(image,dpi,view):
 # Fixed Sakura-dark benchmark geometry only. A broad amber host fallback rule
 # and blue World coverage are rejection guards, never universal visual PASS.
 im=image.convert('RGB');left=round(12*dpi/1.5);right=round(686*dpi/1.5)
 bottom=min(im.height,round(850*dpi/1.5));width=max(1,right-left)
 for y in range(round(100*dpi/1.5),bottom):
  amber=sum(1 for x in range(left,min(right,im.width)) if (lambda c:c[0]>240 and 150<c[1]<220 and 70<c[2]<150)(im.getpixel((x,y))))
  if amber/width>.95:return {'verdict':'render-fallback','amberLineY':y}
 pixels=[im.getpixel((x,y)) for y in range(round(440*dpi/1.5),bottom,4) for x in range(left,min(right,im.width),4)]
 blue=sum(1 for r,g,b in pixels if b>g*1.35 and g>r*1.25 and b>70)/max(1,len(pixels))
 return {'verdict':('world-color-evidence; human-review-required' if blue>.12 else 'world-not-visually-confirmed') if view=='world' else 'no-fallback-line; human-review-required','blueFraction':blue}

def system_times():
 idle,kernel,user=(wt.FILETIME() for _ in range(3))
 if not ctypes.windll.kernel32.GetSystemTimes(ctypes.byref(idle),ctypes.byref(kernel),ctypes.byref(user)):raise OSError('GetSystemTimes failed')
 return filetime(idle),filetime(kernel)+filetime(user)
def sample_process(pid,duration,interval=.25,active_hwnd=None):
 user=ctypes.windll.user32
 user.GetForegroundWindow.restype=wt.HWND
 user.GetWindowThreadProcessId.argtypes=[wt.HWND,ctypes.POINTER(wt.DWORD)]
 def active():
  hwnd=user.GetForegroundWindow();p=wt.DWORD();user.GetWindowThreadProcessId(hwnd,ctypes.byref(p))
  return {'active':p.value==pid,'exactWindow':hwnd==active_hwnd,'foregroundAvailable':bool(hwnd)}
 counter=ProcessCounter(pid);rows=[];start=time.perf_counter();initial=counter.read();sys0=system_times()
 try:
  while True:
   elapsed=time.perf_counter()-start;rows.append({'t':elapsed,**counter.read(),**(active() if active_hwnd is not None else {})})
   if elapsed>=duration:break
   time.sleep(min(interval,duration-elapsed))
  elapsed=time.perf_counter()-start;last=counter.read();sys1=system_times()
 finally:counter.close()
 delta=sys1[1]-sys0[1]
 return {'elapsedSeconds':elapsed,'cpu':cpu_percent(last['cpu100ns']-initial['cpu100ns'],elapsed,os.cpu_count()),'workingSetMiB':summary([r['workingSetMiB'] for r in rows]),'privateMiB':summary([r['privateMiB'] for r in rows]),'systemBusyPercent':100*(1-(sys1[0]-sys0[0])/delta) if delta else None,'activeFraction':sum(r['active'] for r in rows)/len(rows) if active_hwnd is not None else None,'rawSamples':rows}
