(() => {
  const SIZE = 25;
  
  const makeFloor = (id, name, subtitle, palette, description, props = {}) => {
    const map = Array.from({length: SIZE}, (_, y) =>
      Array.from({length: SIZE}, (_, x) => (x===0||y===0||x===SIZE-1||y===SIZE-1) ? "#" : ".")
    );
    (props.walls || []).forEach(([x,y]) => { if(map[y] && map[y][x]) map[y][x]="#"; });
    (props.water || []).forEach(([x,y]) => { if(map[y] && map[y][x]) map[y][x]="~"; });
    (props.bridges || []).forEach(([x,y]) => { if(map[y] && map[y][x]) map[y][x]="="; });
    (props.spikes || []).forEach(([x,y]) => { if(map[y] && map[y][x]) map[y][x]="^"; });
    
    const start = props.start || [2,12];
    const stairs = props.stairs || [22,12];
    map[start[1]][start[0]] = "P";
    map[stairs[1]][stairs[0]] = "S";
    (props.switches || []).forEach(([x,y]) => { if(map[y] && map[y][x]!== "#") map[y][x]="X"; });
    
    return {
      id, name, subtitle, palette, description, map: map.map(row=>row.join("")),
      start, stairs,
      bubbles: props.bubbles || [],
      treasures: props.treasures || [],
      switches: props.switches || [],
      decor: props.decor || []
    };
  };

  window.DUNGEON_FLOORS = [
    // FLOOR 1
// FLOOR 1
makeFloor(1,"Mossy Entrance","The first whisper beneath the island",{
  ground:"#617d68",
  groundAlt:"#6d8b72",
  wall:"#344d48",
  wallTop:"#54776b",
  water:"#477e91",
  accent:"#b6f3d2"
},"Navigate the labyrinth. Find the secret rooms. Reach the stairs.",{
  start:[2,2],
  stairs:[22,22],

  // Winding maze with narrow corridors and dead ends
  walls:(() => {
    const walls = [];
    const carved = new Set();
    const visited = new Set();

    const key = (x,y) => `${x},${y}`;

    const directions = [
      [0,-1],
      [1,0],
      [0,1],
      [-1,0]
    ];

    function carve(x,y) {
      visited.add(key(x,y));
      carved.add(key(2+x*2,2+y*2));

      const shuffled = [...directions].sort(() => Math.random()-0.5);

      for (const [dx,dy] of shuffled) {
        const nx = x+dx;
        const ny = y+dy;

        if (nx<0 || nx>10 || ny<0 || ny>10) continue;
        if (visited.has(key(nx,ny))) continue;

        carved.add(key(2+x+nx,2+y+ny));
        carve(nx,ny);
      }
    }

    carve(0,0);

    for (let y=1;y<SIZE-1;y++) {
      for (let x=1;x<SIZE-1;x++) {
        if (!carved.has(key(x,y))) {
          walls.push([x,y]);
        }
      }
    }

    return walls;
  })(),

  bubbles:[
    [3,3],[6,3],[9,3],[12,3],[15,3],[18,3],[21,3],
    [3,6],[6,6],[9,6],[12,6],[15,6],[18,6],[21,6],
    [3,9],[6,9],[9,9],[12,9],[15,9],[18,9],[21,9],
    [3,12],[6,12],[9,12],[12,12],[15,12],[18,12],[21,12],
    [3,15],[6,15],[9,15],[12,15],[15,15],[18,15],[21,15],
    [3,18],[6,18],[9,18],[12,18],[15,18],[18,18],[21,18],
    [3,21],[6,21],[9,21],[12,21],[15,21],[18,21],[21,21]
  ],

  treasures:[
    [6,10],[9,10],[12,10],
    [15,10],[18,10],[21,10]
  ],

  decor:[
    [2,5,"fern"],
    [10,3,"flower"],
    [20,2,"fern"],
    [8,20,"flower"]
  ]
}),
    // FLOOR 2
    makeFloor(2,"Crystal Caverns","A quiet cave filled with monsters",{
      ground:"#4a3b5a",groundAlt:"#5a486b",wall:"#2e2340",wallTop:"#4a3b5a",water:"#3f6f91",accent:"#ffd700"
    },"Defeat all the slimes to unlock the stairs.",{
      start:[2,2], stairs:[22,22],
      walls:[
        [5,5],[5,6],[6,5], 
        [10,4],[11,4],[10,5],
        [15,8],[16,8],[15,9],
        [8,12],[9,12],[8,13],
        [18,15],[19,15],[18,16],
        [4,18],[5,18],[4,19],
        [12,20],[13,20],[12,21]
      ],
      bubbles:[[3,3],[7,7],[12,3],[17,3],[21,4],[3,10],[7,15],[12,10],[17,12],[21,10],[3,20],[7,20],[12,17],[17,20],[21,20]],
      treasures:[[6,6],[15,15],[20,5]],
      decor:[[3,3,"crystal"],[20,20,"crystal"]]
    }),
    
    
    // FLOOR 3

    // FLOOR 3
    makeFloor(3,"Sunken Hall","Water remembers every footstep",{
      ground:"#536b78",groundAlt:"#627e89",wall:"#344653",wallTop:"#536e7a",water:"#286f91",accent:"#8feaff"
    },"Cross the bridges, hit both switches, and avoid the spikes.",{
      start:[2,2], stairs:[22,22],

      // Entire floor filled with water
      water:Array.from({length: (SIZE-2)*(SIZE-2)}, (_, i) => {
        const x = (i % (SIZE-2)) + 1;
        const y = Math.floor(i / (SIZE-2)) + 1;
        return [x, y];
      }),

      // Continuous 3-block-wide bridge from start to stairs
      bridges:[
        // Starting horizontal connection
        ...Array.from({length:10},(_,i)=>[i+1,2]),

        // Main vertical bridge
        ...Array.from({length:20},(_,i)=>[10, i+2]),
        ...Array.from({length:20},(_,i)=>[11, i+2]),
        ...Array.from({length:20},(_,i)=>[12, i+2]),

        // Connect to stairs
        ...Array.from({length:11},(_,i)=>[12+i,21]),
        ...Array.from({length:11},(_,i)=>[12+i,22]),
        ...Array.from({length:11},(_,i)=>[12+i,23])
      ],

      switches:[[3,2],[22,20]],

      // Spikes along the bridge edges
      spikes:[
        [10,6],[12,8],[10,11],[12,14],
        [10,17],[12,19],[16,21],[19,23]
      ],

      bubbles:[[3,10],[4,10],[9,10],[10,10],[15,10],[16,10],[21,10]],
      treasures:[[3,22],[22,2]],
      decor:[[3,3,"reed"],[22,22,"reed"]]
    }),


    
    // FLOOR 4 — FORGOTTEN LIBRARY
makeFloor(4,"Forgotten Library","Dusty pages hold a sleeping light",{
  ground:"#786b65",
  groundAlt:"#8b7b70",
  wall:"#4b4149",
  wallTop:"#77616b",
  water:"#466c83",
  accent:"#ffe2a6"
},"Explore the forgotten library, defeat its guardians, activate all three ancient switches and unlock the stairs.",{
  start:[2,12],
  stairs:[22,12],

  // Dense bookshelf maze with narrow passages
  walls:[
    // Upper-left bookshelf sections
    [4,2],[5,2],[6,2],[7,2],[8,2],
    [4,3],[8,3],
    [4,4],[5,4],[6,4],[7,4],[8,4],

    [2,6],[3,6],[4,6],[5,6],
    [2,7],[5,7],
    [2,8],[3,8],[4,8],[5,8],

    // Upper-middle bookshelf sections
    [11,2],[12,2],[13,2],[14,2],[15,2],
    [11,3],[15,3],
    [11,4],[12,4],[13,4],[14,4],[15,4],

    [9,6],[10,6],[11,6],[12,6],
    [9,7],[12,7],
    [9,8],[10,8],[11,8],[12,8],

    // Upper-right bookshelf sections
    [18,2],[19,2],[20,2],[21,2],
    [18,3],[21,3],
    [18,4],[19,4],[20,4],[21,4],

    [16,6],[17,6],[18,6],[19,6],[20,6],
    [16,7],[20,7],
    [16,8],[17,8],[18,8],[19,8],[20,8],

    // Middle-left bookshelf sections
    [4,10],[5,10],[6,10],[7,10],
    [4,11],[7,11],
    [4,13],[5,13],[6,13],[7,13],

    // Middle-right bookshelf sections
    [16,10],[17,10],[18,10],[19,10],
    [16,11],[19,11],
    [16,13],[17,13],[18,13],[19,13],

    // Lower-left bookshelf sections
    [2,16],[3,16],[4,16],[5,16],
    [2,17],[5,17],
    [2,18],[3,18],[4,18],[5,18],

    [8,16],[9,16],[10,16],
    [8,17],[10,17],
    [8,18],[9,18],[10,18],

    // Lower-middle bookshelf sections
    [12,16],[13,16],[14,16],[15,16],
    [12,17],[15,17],
    [12,18],[13,18],[14,18],[15,18],

    // Lower-right bookshelf sections
    [18,16],[19,16],[20,16],[21,16],
    [18,17],[21,17],
    [18,18],[19,18],[20,18],[21,18],

    [6,21],[7,21],[8,21],[9,21],
    [6,22],[9,22],

    [12,21],[13,21],[14,21],[15,21],
    [12,22],[15,22]
  ],

  // Three ancient switches
  switches:[
    [10,5],
    [12,12],
    [17,20]
  ],

  // Dangerous corridors
  spikes:[
    [6,9],[7,9],
    [13,5],[14,5],
    [14,9],[15,9],
    [8,12],[9,12],
    [13,14],[14,14],
    [6,19],[7,19],
    [16,19],[17,19],
    [20,12]
  ],

  bubbles:[
    [3,3],[9,3],[16,3],[22,3],
    [6,5],[10,5],[14,6],[22,7],
    [3,10],[8,10],[12,10],[21,10],
    [3,14],[10,14],[15,14],[22,14],
    [6,20],[10,20],[13,20],[20,21],
    [3,22],[18,22]
  ],

  treasures:[
    [3,4],
    [10,3],
    [17,5],
    [7,12],
    [20,12],
    [3,20],
    [11,20],
    [22,22]
  ],

  decor:[
    [3,3,"book"],
    [9,3,"book"],
    [16,3,"book"],
    [22,5,"book"],
    [6,8,"book"],
    [13,7,"book"],
    [21,9,"book"],
    [3,15,"book"],
    [11,15,"book"],
    [21,15,"book"],
    [7,20,"book"],
    [14,20,"book"],
    [22,21,"book"]
  ]
}),

    
    // FLOOR 5
    makeFloor(5,"Heart of the Dungeon","The island's forgotten light",{
      ground:"#625d7d",groundAlt:"#746d91",wall:"#393651",wallTop:"#5b5678",water:"#3f6f91",accent:"#ffd88c"
    },"Reach the ancient heart. Its story is only beginning.",{
      walls:[[5,5],[5,6],[5,10],[5,11],[11,5],[11,6],[11,10],[11,11]],
      bubbles:[[3,8],[8,3],[13,8],[8,13],[3,16],[6,6],[10,6],[15,16],[18,8],[20,18],[5,13],[9,19],[16,4],[21,11]],
      treasures:[[3,3],[13,3],[8,8]],
      decor:[[3,6,"crystal"],[13,6,"crystal"],[3,10,"crystal"],[13,10,"crystal"]]
    })
  ];
})();
