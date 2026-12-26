const rig = {
  "character": "bramble",
  "version": 1,
  "naturalFacing": "right",
  "referenceNote": "Original bramble.webp mirrored horizontally to match right-facing rig",
  "coordinateSystem": {
    "origin": "root pivot at feet midpoint (ground contact) in character local space; +x right (facing direction), +y down",
    "units": "px",
    "rotation": "degrees, positive = clockwise in canvas coordinates (y-down)",
    "assemblyRule": "worldPos(part) = worldPos(parent) + rotate(part.restOffset, parent.worldAngle); worldAngle(part) = parent.worldAngle + localAngle(part); draw part with part.pivot placed at worldPos(part), sorted ascending by zOrder"
  },
  "assembledSize": {
    "width": 495,
    "height": 489,
    "targetHeightPx": 512,
    "recommendedInAppScale": 0.5235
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
      "scarf_1",
      "scarf_2",
      "scarf_3"
    ],
    [
      "lantern"
    ]
  ],
  "parts": [
    {
      "id": "scarf_1",
      "file": "parts/scarf_1.png",
      "parent": "torso",
      "zOrder": 15,
      "width": 86,
      "height": 101,
      "pivot": {
        "x": 74.0,
        "y": 30.3
      },
      "restOffset": {
        "x": -27.3,
        "y": -155.4
      },
      "rotationRange": [
        -25,
        25
      ],
      "role": "chain_scarf",
      "side": "center"
    },
    {
      "id": "scarf_2",
      "file": "parts/scarf_2.png",
      "parent": "scarf_1",
      "zOrder": 14,
      "width": 112,
      "height": 143,
      "pivot": {
        "x": 92.0,
        "y": 43.5
      },
      "restOffset": {
        "x": -55.0,
        "y": 16.2
      },
      "rotationRange": [
        -35,
        35
      ],
      "role": "chain_scarf",
      "side": "center"
    },
    {
      "id": "scarf_3",
      "file": "parts/scarf_3.png",
      "parent": "scarf_2",
      "zOrder": 13,
      "width": 97,
      "height": 131,
      "pivot": {
        "x": 77.0,
        "y": 65.0
      },
      "restOffset": {
        "x": -73.0,
        "y": 33.5
      },
      "rotationRange": [
        -45,
        45
      ],
      "role": "chain_scarf",
      "side": "center"
    },
    {
      "id": "upper_leg_l",
      "file": "parts/upper_leg_l.png",
      "parent": "torso",
      "zOrder": 22,
      "width": 112,
      "height": 147,
      "pivot": {
        "x": 38.1,
        "y": 18.9
      },
      "restOffset": {
        "x": 29.4,
        "y": -29.4
      },
      "rotationRange": [
        -45,
        50
      ],
      "role": "hip",
      "side": "l"
    },
    {
      "id": "lower_leg_l",
      "file": "parts/lower_leg_l.png",
      "parent": "upper_leg_l",
      "zOrder": 21,
      "width": 102,
      "height": 116,
      "pivot": {
        "x": 42.8,
        "y": 18.9
      },
      "restOffset": {
        "x": 48.3,
        "y": 97.0
      },
      "rotationRange": [
        -15,
        70
      ],
      "role": "knee",
      "side": "l"
    },
    {
      "id": "upper_arm_l",
      "file": "parts/upper_arm_l.png",
      "parent": "torso",
      "zOrder": 28,
      "width": 135,
      "height": 127,
      "pivot": {
        "x": 27.0,
        "y": 30.5
      },
      "restOffset": {
        "x": 50.4,
        "y": -130.2
      },
      "rotationRange": [
        -75,
        60
      ],
      "role": "shoulder",
      "side": "l"
    },
    {
      "id": "forearm_l",
      "file": "parts/forearm_l.png",
      "parent": "upper_arm_l",
      "zOrder": 29,
      "width": 158,
      "height": 134,
      "pivot": {
        "x": 23.1,
        "y": 107.2
      },
      "restOffset": {
        "x": 56.7,
        "y": 63.5
      },
      "rotationRange": [
        -55,
        45
      ],
      "role": "elbow",
      "side": "l"
    },
    {
      "id": "lantern",
      "file": "parts/lantern.png",
      "parent": "forearm_l",
      "zOrder": 30,
      "width": 101,
      "height": 200,
      "pivot": {
        "x": 50.5,
        "y": 12.6
      },
      "restOffset": {
        "x": 107.4,
        "y": -53.6
      },
      "rotationRange": [
        -35,
        35
      ],
      "role": "chain_prop",
      "side": "l"
    },
    {
      "id": "head",
      "file": "parts/head.png",
      "parent": "torso",
      "zOrder": 42,
      "width": 162,
      "height": 202,
      "pivot": {
        "x": 81.0,
        "y": 173.7
      },
      "restOffset": {
        "x": 4.2,
        "y": -144.9
      },
      "rotationRange": [
        -22,
        22
      ],
      "role": "head",
      "side": "center"
    },
    {
      "id": "upper_leg_r",
      "file": "parts/upper_leg_r.png",
      "parent": "torso",
      "zOrder": 44,
      "width": 122,
      "height": 152,
      "pivot": {
        "x": 80.5,
        "y": 18.9
      },
      "restOffset": {
        "x": -29.4,
        "y": -29.4
      },
      "rotationRange": [
        -50,
        45
      ],
      "role": "hip",
      "side": "r"
    },
    {
      "id": "lower_leg_r",
      "file": "parts/lower_leg_r.png",
      "parent": "upper_leg_r",
      "zOrder": 45,
      "width": 103,
      "height": 118,
      "pivot": {
        "x": 41.2,
        "y": 18.9
      },
      "restOffset": {
        "x": -48.3,
        "y": 100.3
      },
      "rotationRange": [
        -15,
        70
      ],
      "role": "knee",
      "side": "r"
    },
    {
      "id": "torso",
      "file": "parts/torso.png",
      "parent": "root",
      "zOrder": 50,
      "width": 172,
      "height": 230,
      "pivot": {
        "x": 82.6,
        "y": 188.6
      },
      "restOffset": {
        "x": 0,
        "y": -172.2
      },
      "rotationRange": [
        -12,
        12
      ],
      "role": "spine",
      "side": "center"
    },
    {
      "id": "upper_arm_r",
      "file": "parts/upper_arm_r.png",
      "parent": "torso",
      "zOrder": 64,
      "width": 128,
      "height": 131,
      "pivot": {
        "x": 97.3,
        "y": 23.1
      },
      "restOffset": {
        "x": -46.2,
        "y": -130.2
      },
      "rotationRange": [
        -65,
        65
      ],
      "role": "shoulder",
      "side": "r"
    },
    {
      "id": "forearm_r",
      "file": "parts/forearm_r.png",
      "parent": "upper_arm_r",
      "zOrder": 66,
      "width": 112,
      "height": 101,
      "pivot": {
        "x": 26.9,
        "y": 46.5
      },
      "restOffset": {
        "x": -60.9,
        "y": 29.4
      },
      "rotationRange": [
        -75,
        45
      ],
      "role": "elbow",
      "side": "r"
    },
    {
      "id": "scroll",
      "file": "parts/scroll.png",
      "parent": "forearm_r",
      "zOrder": 65,
      "width": 161,
      "height": 182,
      "pivot": {
        "x": 77.3,
        "y": 94.6
      },
      "restOffset": {
        "x": -10.5,
        "y": -27.3
      },
      "rotationRange": [
        -30,
        30
      ],
      "role": "prop",
      "side": "r"
    }
  ]
} as const;
export default rig;
