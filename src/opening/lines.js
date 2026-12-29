/* Marley's game lines: what each one says, and her signing for it.
   Motion files in lines/ and congratsMotion.js are recorded from video; niceTry is posed by hand in roundSigns.js. */
import{congrats,niceTry}from'./roundSigns.js';
import good from'./lines/good.json';
import thanks from'./lines/thanks.json';
import time from'./lines/time.json';
export const LINES={
 time:{text:'Time’s up!',motion:time},
 good:{text:'Good job!',motion:good},
 congrats:{text:'Congratulations!',motion:congrats},
 niceTry:{text:'Nice try!',motion:niceTry},
 thanks:{text:'Sign Speak, thank you for this opportunity. Happy Holidays and Happy New Year.',motion:thanks}};
