const rig = {
  "character": "moss",
  "version": 1,
  "naturalFacing": "right",
  "referenceNote": "Original moss-walk-sheet.webp frame 0 (flying pose per PR #76) mirrored horizontally to face right",
  "coordinateSystem": {
    "origin": "root pivot at feet midpoint (ground contact) in character local space; +x right (facing direction), +y down",
    "units": "px",
    "rotation": "degrees, positive = clockwise in canvas coordinates (y-down)",
    "assemblyRule": "worldPos(part) = worldPos(parent) + rotate(part.restOffset, parent.worldAngle); worldAngle(part) = parent.worldAngle + localAngle(part); draw part with part.pivot placed at worldPos(part), sorted ascending by zOrder"
  },
  "assembledSize": {
    "width": 426,
    "height": 468,
    "targetHeightPx": 512,
    "recommendedInAppScale": 0.547
  },
  "root": {
    "x": 0,
    "y": 0
  },
  "virtualPivots": {
    "root": {
      "x": 0,
      "y": 0,
      "note": "feet midpoint / ground hover anchor"
    },
    "spine": {
      "part": "torso",
      "note": "torso.pivot is placed at the hips/spine"
    }
  },
  "secondaryChains": [
    [
      "wing_r_inner",
      "wing_r_outer"
    ],
    [
      "wing_l_inner",
      "wing_l_outer"
    ],
    [
      "cape_1",
      "cape_2"
    ],
    [
      "tail"
    ]
  ],
  "parts": [
    {
      "id": "wing_l_inner",
      "file": "parts/wing_l_inner.png",
      "parent": "torso",
      "zOrder": 10,
      "width": 134,
      "height": 281,
      "pivot": {
        "x": 18.4,
        "y": 25.3
      },
      "restOffset": {
        "x": 41.4,
        "y": -135.7
      },
      "rotationRange": [
        -35,
        35
      ],
      "role": "wing",
      "side": "l"
    },
    {
      "id": "wing_l_outer",
      "file": "parts/wing_l_outer.png",
      "parent": "wing_l_inner",
      "zOrder": 11,
      "width": 151,
      "height": 249,
      "pivot": {
        "x": 121.5,
        "y": 111.0
      },
      "restOffset": {
        "x": 6.1,
        "y": 33.7
      },
      "rotationRange": [
        -40,
        40
      ],
      "role": "wing_outer",
      "side": "l"
    },
    {
      "id": "tail",
      "file": "parts/tail.png",
      "parent": "torso",
      "zOrder": 14,
      "width": 217,
      "height": 120,
      "pivot": {
        "x": 182.3,
        "y": 52.8
      },
      "restOffset": {
        "x": -50.6,
        "y": -18.4
      },
      "rotationRange": [
        -25,
        25
      ],
      "role": "chain_tail",
      "side": "center"
    },
    {
      "id": "cape_1",
      "file": "parts/cape_1.png",
      "parent": "torso",
      "zOrder": 18,
      "width": 148,
      "height": 167,
      "pivot": {
        "x": 112.5,
        "y": 20.7
      },
      "restOffset": {
        "x": -20.7,
        "y": -138.0
      },
      "rotationRange": [
        -25,
        25
      ],
      "role": "chain_cape",
      "side": "center"
    },
    {
      "id": "cape_2",
      "file": "parts/cape_2.png",
      "parent": "cape_1",
      "zOrder": 17,
      "width": 189,
      "height": 166,
      "pivot": {
        "x": 155.0,
        "y": 23.0
      },
      "restOffset": {
        "x": -74.0,
        "y": 86.8
      },
      "rotationRange": [
        -35,
        35
      ],
      "role": "chain_cape",
      "side": "center"
    },
    {
      "id": "upper_arm_l",
      "file": "parts/upper_arm_l.png",
      "parent": "torso",
      "zOrder": 52,
      "width": 100,
      "height": 58,
      "pivot": {
        "x": 16.1,
        "y": 30.2
      },
      "restOffset": {
        "x": 32.2,
        "y": -133.4
      },
      "rotationRange": [
        -55,
        55
      ],
      "role": "shoulder",
      "side": "l"
    },
    {
      "id": "forearm_l",
      "file": "parts/forearm_l.png",
      "parent": "upper_arm_l",
      "zOrder": 53,
      "width": 99,
      "height": 54,
      "pivot": {
        "x": 82.7,
        "y": 27.0
      },
      "restOffset": {
        "x": -0.4,
        "y": -8.2
      },
      "rotationRange": [
        -45,
        45
      ],
      "role": "elbow",
      "side": "l"
    },
    {
      "id": "spyglass",
      "file": "parts/spyglass.png",
      "parent": "forearm_l",
      "zOrder": 54,
      "width": 194,
      "height": 72,
      "pivot": {
        "x": 46.6,
        "y": 38.9
      },
      "restOffset": {
        "x": -1.5,
        "y": -1.1
      },
      "rotationRange": [
        -25,
        25
      ],
      "role": "prop",
      "side": "l"
    },
    {
      "id": "wing_r_inner",
      "file": "parts/wing_r_inner.png",
      "parent": "torso",
      "zOrder": 19,
      "width": 166,
      "height": 298,
      "pivot": {
        "x": 142.8,
        "y": 25.3
      },
      "restOffset": {
        "x": -50.6,
        "y": -142.6
      },
      "rotationRange": [
        -40,
        40
      ],
      "role": "wing",
      "side": "r"
    },
    {
      "id": "wing_r_outer",
      "file": "parts/wing_r_outer.png",
      "parent": "wing_r_inner",
      "zOrder": 20,
      "width": 181,
      "height": 260,
      "pivot": {
        "x": 28.5,
        "y": 116.4
      },
      "restOffset": {
        "x": -3.3,
        "y": 39.1
      },
      "rotationRange": [
        -45,
        45
      ],
      "role": "wing_outer",
      "side": "r"
    },
    {
      "id": "torso",
      "file": "parts/torso.png",
      "parent": "root",
      "zOrder": 50,
      "width": 222,
      "height": 300,
      "pivot": {
        "x": 106.6,
        "y": 198.0
      },
      "restOffset": {
        "x": 0,
        "y": -197.8
      },
      "rotationRange": [
        -15,
        15
      ],
      "role": "spine",
      "side": "center"
    },
    {
      "id": "head",
      "file": "parts/head.png",
      "parent": "torso",
      "zOrder": 60,
      "width": 169,
      "height": 244,
      "pivot": {
        "x": 77.7,
        "y": 205.0
      },
      "restOffset": {
        "x": 6.9,
        "y": -135.7
      },
      "rotationRange": [
        -25,
        25
      ],
      "role": "head",
      "side": "center"
    },
    {
      "id": "upper_arm_r",
      "file": "parts/upper_arm_r.png",
      "parent": "torso",
      "zOrder": 68,
      "width": 84,
      "height": 80,
      "pivot": {
        "x": 63.8,
        "y": 18.4
      },
      "restOffset": {
        "x": -32.2,
        "y": -119.6
      },
      "rotationRange": [
        -65,
        55
      ],
      "role": "shoulder",
      "side": "r"
    },
    {
      "id": "forearm_r",
      "file": "parts/forearm_r.png",
      "parent": "upper_arm_r",
      "zOrder": 69,
      "width": 95,
      "height": 90,
      "pivot": {
        "x": 63.0,
        "y": 12.8
      },
      "restOffset": {
        "x": -42.8,
        "y": 47.4
      },
      "rotationRange": [
        -65,
        45
      ],
      "role": "elbow",
      "side": "r"
    }
  ]
} as const;
export default rig;
