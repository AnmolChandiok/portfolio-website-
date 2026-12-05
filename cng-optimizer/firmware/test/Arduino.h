#pragma once
#include <cstdint>
#include <cstring>
#include <cstdio>
#include <cmath>
#include <string>
#include <vector>
#include <algorithm>
#define IRAM_ATTR
#define HIGH 1
#define LOW 0
#define INPUT 0
#define OUTPUT 1
#define RISING 1
#define CHANGE 2
typedef int portMUX_TYPE;
#define portMUX_INITIALIZER_UNLOCKED 0
#define portENTER_CRITICAL(x)
#define portEXIT_CRITICAL(x)
#define portENTER_CRITICAL_ISR(x)
#define portEXIT_CRITICAL_ISR(x)
#define pdMS_TO_TICKS(x) (x)
inline void vTaskDelay(int){}
inline void xTaskCreatePinnedToCore(void(*)(void*),const char*,int,void*,int,void*,int){}
extern int64_t simNow;
struct WriteRec{int64_t t;int pin;int lvl;};
extern std::vector<WriteRec> writes;
extern int pinState[64];
inline void digitalWrite(int p,int v){pinState[p]=v;writes.push_back({simNow,p,v});}
inline int digitalRead(int p){return pinState[p];}
inline void pinMode(int,int){}
inline uint32_t millis(){return simNow/1000;}
inline uint32_t analogReadMilliVolts(int){return 1500;}
inline void analogReadResolution(int){}
inline int digitalPinToInterrupt(int p){return p;}
inline void attachInterrupt(int,void(*)(),int){}
template<class T> T constrain(T v,T a,T b){return v<a?a:v>b?b:v;}
class String{public:std::string s;String(){} String(const char*c):s(c){} String(const std::string&x):s(x){}
 void trim(){} int length()const{return s.size();} int indexOf(char c)const{auto i=s.find(c);return i==std::string::npos?-1:(int)i;}
 String substring(int a,int b=-1)const{return String(b<0?s.substr(a):s.substr(a,b-a));} void toUpperCase(){for(auto&c:s)c=toupper(c);}
 bool operator==(const char*c)const{return s==c;} bool operator!=(const char*c)const{return s!=c;} float toFloat()const{return atof(s.c_str());}
 bool startsWith(const char*c)const{return s.rfind(c,0)==0;} const char*c_str()const{return s.c_str();} String&operator+=(char c){s+=c;return*this;}};
struct SerialT{void begin(int){} template<class...A>void printf(const char*f,A...a){::printf(f,a...);} void println(const char*c=""){::puts(c);} void print(const char*c){::printf("%s",c);} int available(){return 0;} int read(){return -1;}};
extern SerialT Serial;
inline void noInterrupts(){} inline void interrupts(){}
