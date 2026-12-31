// 配置の基準線図。寸法は mm。組立の形状・投影画像は読み込まない。
// c++ -std=c++17 analysis/profiles.cpp -o /tmp/profiles $(pkg-config --cflags --libs cairo) && /tmp/profiles
#include <cairo.h>
#include <cmath>
#include <string>
#include <algorithm>
using namespace std;
namespace {
constexpr int W=800,H=640;
constexpr int navy=0x193449, blue=0x167e88, orange=0xe35716, white=0xffffff, light=0xe5eef3;
constexpr double rad=M_PI/180;
cairo_t *c;
cairo_surface_t *sheet;
double s;
int rows;
void color(int rgb){cairo_set_source_rgb(c,(rgb>>16)/255.,((rgb>>8)&255)/255.,(rgb&255)/255.);}
void paint(int fill,int edge=navy,double weight=2.5){
    if(fill>=0){color(fill);cairo_fill_preserve(c);}
    color(edge);cairo_set_line_width(c,weight/s);cairo_stroke(c);
}
void rect(double x,double z,double w,double h,int fill=white,int edge=navy,double r=0){
    r=min({r,w/2,h/2});
    if(!r)cairo_rectangle(c,x-w/2,z-h/2,w,h);
    else{
        double a=w/2-r,b=h/2-r;
        cairo_new_sub_path(c);
        cairo_arc(c,x+a,z+b,r,0,M_PI/2);cairo_arc(c,x-a,z+b,r,M_PI/2,M_PI);
        cairo_arc(c,x-a,z-b,r,M_PI,1.5*M_PI);cairo_arc(c,x+a,z-b,r,1.5*M_PI,2*M_PI);
        cairo_close_path(c);
    }
    paint(fill,edge);
}
void line(double x,double z,double X,double Z,int rgb=navy,double stroke=2.5){
    cairo_move_to(c,x,z);cairo_line_to(c,X,Z);paint(-1,rgb,stroke);
}
void axis(double x,double z,double X,double Z){
    double d[]={7/s,5/s};cairo_set_dash(c,d,2,0);line(x,z,X,Z,blue,1.8);cairo_set_dash(c,nullptr,0,0);
}
void text(double x,double z,const string &str,int size,int rgb,bool right=false){
    cairo_save(c);cairo_translate(c,x,z);cairo_scale(c,1/s,-1/s);
    cairo_select_font_face(c,"Noto Sans CJK JP",CAIRO_FONT_SLANT_NORMAL,CAIRO_FONT_WEIGHT_BOLD);
    cairo_set_font_size(c,size);cairo_text_extents_t box;cairo_text_extents(c,str.c_str(),&box);
    color(rgb);cairo_move_to(c,right?-box.x_advance:0,0);cairo_show_text(c,str.c_str());cairo_restore(c);
}
void page(int n){
    rows=n;sheet=cairo_image_surface_create(CAIRO_FORMAT_RGB24,W*2,H*rows);
    c=cairo_create(sheet);color(white);cairo_paint(c);cairo_set_line_join(c,CAIRO_LINE_JOIN_ROUND);
}
void save(const string &file){
    auto path="cad/airframe-model/review/"+file+".png";
    if(cairo_surface_write_to_png(sheet,path.c_str())!=CAIRO_STATUS_SUCCESS)exit(1);
    cairo_destroy(c);cairo_surface_destroy(sheet);
}
void view(int row,int col,string title,string key,string desc,double w,double h,double midX,double midZ,bool right=false){
    cairo_save(c);cairo_translate(c,col*W,(row+1)*H);cairo_scale(c,1,-1);
    cairo_rectangle(c,0,0,W,H);cairo_clip(c);s=1;
    rect(W/2,H/2,W-2,H-2,0xf8fbfc,0xd6e4ea);
    for(int i=40;i<W;i+=40)line(i,90,i,H-90,0xeaf1f4,1);
    for(int j=120;j<H-100;j+=40)line(24,j,W-24,j,0xeaf1f4,1);
    text(30,H-53,title,30,navy);
    text(W-30,H-53,col?(right?"右側面":"左側面"):"正面",25,blue,true);
    line(30,H-74,W-30,H-74,0xbdd6dc,2);line(30,H-74,110,H-74,orange,5);
    text(30,42,key,25,blue);text(W-30,42,desc,22,navy,true);
    s=min(685/w,412/h);cairo_translate(c,W/2,H/2);cairo_scale(c,s,s);cairo_translate(c,-midX,-midZ);
}
void end(){cairo_restore(c);}
void body(bool side){
    double w=side?418:236;
    if(!side)rect(0,273,352,22,light,navy,9);
    rect(0,262,w,76,white,navy,37);
    if(side){
        rect(8,266,316,40,0xffe1ce,orange,19);
        line(-167,241,147,241);rect(-196,263,43,32,navy,navy,10);rect(-222,263,17,22,blue);
    }else{
        rect(0,263,178,34,navy,navy,16);
        for(int d:{-1,1})rect(d*49,263,52,9,white,white,3);
        rect(0,263,26,26,blue,white,13);
    }
    rect(0,302,side?270:150,4,navy);
}
void pack(bool side){
    rect(0,339,side?284:140,70,white,navy,27);
    if(side){
        rect(0,326,178,25,navy,navy,8);rect(-42,326,45,12,orange,orange,3);
        for(int i=0;i<4;i++)line(15*i,320,15*i+8,332,light,4);
    }else rect(0,340,78,62,0xffe1ce,orange,18);
    rect(0,377,side?215:70,6,orange,orange,3);
}
void legs(bool side){
    for(int d:{-1,1}){
        double a=d*(side?90:110),b=d*(side?144:183);
        line(a,221,b,17,navy,20*s);line(a,221,b,17,white,15*s);
        rect(a,213,side?46:31,16,navy,navy,6);
        line(b,18,b-.16*(b-a),53,orange,19*s);
        rect(b,6,side?58:26,12,navy,navy,5);
        if(!side)rect(b,19,22,22,navy,navy,11);
    }
    if(side){line(-180,15,180,15,navy,18*s);for(int d:{-1,1})line(180*d,15,203*d,33,navy,12*s);}
}
void cargo(bool side,double base){
    cairo_save(c);cairo_translate(c,0,base);
    int w=side?162:216;
    rect(0,56,w,104,0xfff7a9,navy,17);
    line(-w/2,90,w/2,90,navy,5*s);
    for(int d:{-1,1})rect(side?0:68*d,3,side?118:31,6,navy);
    if(side){
        line(75,63,137,96,navy,16*s);rect(137,96,24,24,orange,navy,12);
        rect(137,96,12,12,navy,navy,6);
    }else for(int d:{-1,1})rect(d*65,87,18,20,orange);
    rect(0,49,side?138:178,58,0xfff475,navy,7);
    double hx=side?-44:-58;
    cairo_move_to(c,hx,29);cairo_line_to(c,hx-17,51);
    cairo_curve_to(c,hx-25,66,hx-9,73,hx,62);
    cairo_curve_to(c,hx+9,73,hx+25,66,hx+17,51);cairo_close_path(c);
    paint(navy);
    line(hx+2,60,hx-6,50,white,2.5*s);line(hx-6,50,hx+4,50,white,2.5*s);line(hx+4,50,hx-2,39,white,2.5*s);
    text(side?-18:-27,34,"AED",round(s*(side?33:41)),navy);rect(0,110,44,4,light);
    cairo_restore(c);
}
void lift(bool side,bool equipment=true){
    rect(0,223,side?130:144,2,navy);
    for(int d:{-1,1}){
        double x=(side?52:59)*d;
        rect(x,182,12,78,light);rect(x,141,18,10,navy);
    }
    if(side){
        rect(0,184,56,74,light,navy,10);
        if(equipment){
            rect(-9,191,31,47,light);
            for(int d:{-1,1})rect(-9+d*14,191,3,56,orange,orange);
            rect(-48,191,29,42,0xffe1ce);
        }
    }else{
        if(equipment){rect(-27,191,56,56,0xffe1ce,orange,28);rect(-27,191,34,34,navy,navy,17);}
        rect(39,184,34,74,light,navy,10);
    }
}
void detail(bool side){
    view(0,side,"取付板   /   案内レールと支持脚","取付板  144 × 130 mm","支持点  4 か所",164,106,0,180,true);
    if(side)cairo_scale(c,-1,1);
    lift(side,false);end();
    view(1,side,"送り台   /   駆動部","前後送り  約18.95 mm","軸受と減速機",side?106:62,79,side?21:0,197,true);
    if(side){
        rect(-15,191,18,12,light);rect(34.5,191,19,12,light);
        for(int x:{-13,32})rect(x,201,8,41,navy);
        rect(-19,191,7,24,light);
        rect(49,191,26,42,orange);rect(64,191,5,28,navy);
    }else{
        rect(0,201,23,41,navy);rect(0,191,42,42,orange,orange,21);
        rect(0,191,28,28,navy,navy,14);
    }
    axis(side?-33:-30,191,side?76:30,191);end();
    view(2,side,"巻き胴   /   つばと端止め","胴径  47.1 mm","つば径  56 mm",78,67,side?9:0,0,true);
    if(side){
        rect(9.5,0,25,47.1,light);for(double x:{-4.5,23.5})rect(x,0,3,56,orange);
        rect(23,0,5,6,light);
    }else{
        rect(27,0,6,6,light,navy,3);rect(0,0,56,56,orange,navy,28);
    }
    axis(-33,0,36,0);end();
    view(3,side,"着地解除カプラー   /   受け座","座面  Ø42 mm","高さ  29 mm",55,39,0,15,true);
    rect(0,4,42,8,navy);rect(0,11,36,6,orange);
    cairo_move_to(c,-15,14);cairo_line_to(c,-5,23);cairo_line_to(c,5,23);
    cairo_line_to(c,15,14);cairo_close_path(c);paint(light);
    rect(0,26,8,6,navy);axis(0,-2,0,32);end();
    view(4,side,"首振り端末   /   繰り出し時","横ピン  Ø4 mm","軸心から  20 mm",30,27,0,9,true);
    rect(0,10,3.3,20,navy);rect(0,0,side?4:6,4,light,navy,side?2:0);
    axis(0,-4,0,22);end();
    view(5,side,"モーター   /   4基共通","筒部  Ø55.6 mm","銅色の帯  3 mm",74,54,0,23,true);
    rect(0,2,48,4,light);rect(0,15,55.6,22,navy);rect(0,9.5,56,3,orange,orange);
    for(int i:{-2,-1,0,1,2})rect(i*12,18.5,2,9,0x69829b);
    rect(0,29,49,9,navy,navy,4);rect(0,37,20,7,light);rect(0,43,14,4,navy);end();
}
void hook(double base){
    rect(0,base+119,42,14,navy,navy,4);rect(0,base+130,28,10,orange);
    line(0,base+134,0,base+163,navy,3.3*s);
}
void arm(double x,double m,double span,bool fore){
    rect((x+m)/2,301,abs(m-x)+14,28,white,navy,5);
    rect(x,301,46,31,0xffe1ce,orange,5);rect(x,284,50,4,light);
    rect(x,319,40,4,navy);rect(x,323,18,4,light);
    rect(m,267,44,12,fore?0x37c3bf:0xffbb38,navy,6);
    rect(m,298,64,48,0xffe1ce,orange,15);
    rect(m,339,56,34,navy,navy,8);line(m-27,331,m+27,331,orange,3*s);
    rect(m,361,16,12,light);rect(m,376,34,18,navy);
    rect(m,375,2*span,8,navy,navy,4);
    for(int d:{-1,1})line(m+d*.88*span,375,m+d*span,375,orange,8*s);
    rect(m,388,23,8,orange,orange,4);axis(m,246,m,401);
}
void assembly(int pose,bool side){
    const bool folded=pose==1,down=pose==2;
    double root=side?96:152,centre=folded?(side?326:152):(side?267:306);
    if(folded)rect(0,300,side?1000:700,600,-1,blue);
    if(down){line(-410,-644,410,-644,blue);axis(0,-644,0,390);}
    body(side);pack(side);legs(side);lift(side);cargo(side,down?-644:28);hook(down?-644:28);
    if(down)line(0,-481,0,191,orange,3.5);
    for(int d:{-1,1}){
        bool front=!side||d<0;
        double angle=folded?40:(front?33:24);
        arm(d*root,d*centre,228.6*(side?sin(angle*rad):cos(angle*rad)),front);
    }
}
}
int main(){
    page(3);
    for(int col:{0,1}){
        view(0,col,"飛行   /   展開・搭載","腕  230 mm","回転翼  18 in   ×   4",col?925:1050,435,0,197);
        assembly(0,col);end();
        view(1,col,"格納   /   軽バンの外寸上限",col?"長さ  ≤ 1,000 mm":"幅  ≤ 700 mm","高さ  ≤ 600 mm",col?1000:700,600,0,300);
        assembly(1,col);end();
        view(2,col,"引き渡し   /   箱の接地","繰り出し  672 mm","脚底  ＋644 mm",1080,1050,0,-126);
        assembly(2,col);end();
    }
    save("forms");
    page(3);
    for(int col:{0,1}){
        view(0,col,"胴体   /   前照灯・肩","ヒンジ間隔",col?"前後  192 mm":"左右  304 mm",col?460:376,125,0,262);
        body(col);for(int d:{-1,1}){double x=d*(col?96:152);rect(x,271,52,22,navy);axis(x,224,x,317);}end();
        view(1,col,"主電池   /   収納カバー","6S   12 Ah","電池本体  202 × 76 × 61 mm",col?315:172,105,0,344);
        pack(col);rect(0,338,col?202:76,61,-1,blue);end();
        view(2,col,"左右の脚   /   スキッド","箱の下  28 mm","脚底を基準に表示",435,230,0,112);
        legs(col);axis(-207,28,207,28);end();
    }
    save("body");
    page(4);
    for(int i=0;i<4;i++)for(int col:{0,1}){
        bool front=i<2,right=i%2;
        int d=col?((right?1:-1)*(front?1:-1)):(right?-1:1);
        double x=0,m=d*230*(col?sin(48*rad):cos(48*rad));
        double a=(front?33:24)*rad,span=228.6*(col?sin(a):cos(a));
        double lo=min(-25.,m-span),hi=max(25.,m+span);
        view(i,col,string(right?"右":"左")+(front?"前":"後")+"   /   腕と駆動部","角形管  24 × 28 mm","関節座  Ø50   /   灯火  Ø44",hi-lo,156,(lo+hi)/2,325,right);
        arm(x,m,span,front);axis(0,248,0,351);end();
    }
    save("arms");
    page(4);
    for(int col:{0,1}){
        view(0,col,"巻き上げ機   /   巻き取り","巻き胴の軸  約191 mm","脚底基準",166,102,0,182,true);
        if(col)cairo_scale(c,-1,1);
        lift(col);hook(28);end();
        for(int i=0;i<2;i++){
            view(1+i,col,i?"吊索   /   上半分":"カプラー・吊索   /   下半分","中心ずれ  0 mm","鉛直長  336 mm",155,410,0,i?667:310,true);
            axis(0,i?481:110,0,i?853:515);line(0,i?499:163,0,i?835:499,orange,4);
            if(!i)hook(0);
            for(int z:{163+336*i,499+336*i}){line(-50,z,50,z,blue);rect(0,z,12,12,white,blue,6);}
            end();
        }
        view(3,col,"ケース   /   表示と握り","握り内幅  110 mm","箱込み  1,800 g",col?260:254,137,col?32:0,56);
        cargo(col,0);end();
    }
    save("load");
    page(6);
    for(int col:{0,1})detail(col);
    save("detail");
}
