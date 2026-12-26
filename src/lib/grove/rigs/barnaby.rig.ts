const rig = {
  "character": "barnaby",
  "version": 1,
  "naturalFacing": "right",
  "referenceNote": "Original barnaby.webp (already facing right)",
  "coordinateSystem": {
    "origin": "root pivot at feet midpoint (ground contact) in character local space; +x right (facing direction), +y down",
    "units": "px",
    "rotation": "degrees, positive = clockwise in canvas coordinates (y-down)",
    "assemblyRule": "worldPos(part) = worldPos(parent) + rotate(part.restOffset, parent.worldAngle); worldAngle(part) = parent.worldAngle + localAngle(part); draw part with part.pivot placed at worldPos(part), sorted ascending by zOrder"
  },
  "assembledSize": {
    "width": 322,
    "height": 463,
    "targetHeightPx": 512,
    "recommendedInAppScale": 0.5529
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
      "coat_tail_1",
      "coat_tail_2"
    ],
    [
      "cash_bag"
    ]
  ],
  "parts": [
    {
      "id": "coat_tail_1",
      "file": "parts/coat_tail_1.png",
      "parent": "torso",
      "zOrder": 15,
      "width": 128,
      "height": 138,
      "pivot": {
        "x": 107.5,
        "y": 23.5
      },
      "restOffset": {
        "x": -23.5,
        "y": -96.0
      },
      "rotationRange": [
        -22,
        22
      ],
      "role": "chain_coat",
      "side": "center"
    },
    {
      "id": "coat_tail_2",
      "file": "parts/coat_tail_2.png",
      "parent": "coat_tail_1",
      "zOrder": 14,
      "width": 146,
      "height": 137,
      "pivot": {
        "x": 98.7,
        "y": 24.5
      },
      "restOffset": {
        "x": -57.8,
        "y": 89.0
      },
      "rotationRange": [
        -32,
        32
      ],
      "role": "chain_coat",
      "side": "center"
    },
    {
      "id": "upper_leg_l",
      "file": "parts/upper_leg_l.png",
      "parent": "torso",
      "zOrder": 22,
      "width": 69,
      "height": 96,
      "pivot": {
        "x": 34.5,
        "y": 13.7
      },
      "restOffset": {
        "x": 37.2,
        "y": -23.5
      },
      "rotationRange": [
        -35,
        40
      ],
      "role": "hip",
      "side": "l"
    },
    {
      "id": "lower_leg_l",
      "file": "parts/lower_leg_l.png",
      "parent": "upper_leg_l",
      "zOrder": 21,
      "width": 62,
      "height": 92,
      "pivot": {
        "x": 22.3,
        "y": 17.6
      },
      "restOffset": {
        "x": 0,
        "y": 51.8
      },
      "rotationRange": [
        -15,
        55
      ],
      "role": "knee",
      "side": "l"
    },
    {
      "id": "upper_leg_r",
      "file": "parts/upper_leg_r.png",
      "parent": "torso",
      "zOrder": 26,
      "width": 73,
      "height": 101,
      "pivot": {
        "x": 36.5,
        "y": 13.7
      },
      "restOffset": {
        "x": -41.2,
        "y": -17.6
      },
      "rotationRange": [
        -40,
        35
      ],
      "role": "hip",
      "side": "r"
    },
    {
      "id": "lower_leg_r",
      "file": "parts/lower_leg_r.png",
      "parent": "upper_leg_r",
      "zOrder": 25,
      "width": 61,
      "height": 102,
      "pivot": {
        "x": 22.0,
        "y": 17.6
      },
      "restOffset": {
        "x": -2.0,
        "y": 54.5
      },
      "rotationRange": [
        -15,
        55
      ],
      "role": "knee",
      "side": "r"
    },
    {
      "id": "upper_arm_l",
      "file": "parts/upper_arm_l.png",
      "parent": "torso",
      "zOrder": 28,
      "width": 134,
      "height": 87,
      "pivot": {
        "x": 88.4,
        "y": 21.6
      },
      "restOffset": {
        "x": 68.6,
        "y": -184.2
      },
      "rotationRange": [
        -45,
        50
      ],
      "role": "shoulder",
      "side": "l"
    },
    {
      "id": "forearm_l",
      "file": "parts/forearm_l.png",
      "parent": "upper_arm_l",
      "zOrder": 65,
      "width": 151,
      "height": 66,
      "pivot": {
        "x": 22.5,
        "y": 16.6
      },
      "restOffset": {
        "x": -62.0,
        "y": 48.0
      },
      "rotationRange": [
        -50,
        45
      ],
      "role": "elbow",
      "side": "l"
    },
    {
      "id": "torso",
      "file": "parts/torso.png",
      "parent": "root",
      "zOrder": 50,
      "width": 290,
      "height": 269,
      "pivot": {
        "x": 145.0,
        "y": 231.3
      },
      "restOffset": {
        "x": 0,
        "y": -117.6
      },
      "rotationRange": [
        -10,
        10
      ],
      "role": "spine",
      "side": "center"
    },
    {
      "id": "head",
      "file": "parts/head.png",
      "parent": "torso",
      "zOrder": 54,
      "width": 155,
      "height": 186,
      "pivot": {
        "x": 77.5,
        "y": 163.7
      },
      "restOffset": {
        "x": 15.7,
        "y": -178.4
      },
      "rotationRange": [
        -16,
        16
      ],
      "role": "head",
      "side": "center"
    },
    {
      "id": "cash_bag",
      "file": "parts/cash_bag.png",
      "parent": "torso",
      "zOrder": 60,
      "width": 123,
      "height": 131,
      "pivot": {
        "x": 59.0,
        "y": 70.7
      },
      "restOffset": {
        "x": 76.4,
        "y": -131.3
      },
      "rotationRange": [
        -22,
        22
      ],
      "role": "chain_prop",
      "side": "r"
    },
    {
      "id": "upper_arm_r",
      "file": "parts/upper_arm_r.png",
      "parent": "torso",
      "zOrder": 68,
      "width": 152,
      "height": 97,
      "pivot": {
        "x": 100.3,
        "y": 21.6
      },
      "restOffset": {
        "x": -13.7,
        "y": -188.2
      },
      "rotationRange": [
        -45,
        50
      ],
      "role": "shoulder",
      "side": "r"
    },
    {
      "id": "forearm_r",
      "file": "parts/forearm_r.png",
      "parent": "upper_arm_r",
      "zOrder": 70,
      "width": 169,
      "height": 71,
      "pivot": {
        "x": 28.3,
        "y": 16.8
      },
      "restOffset": {
        "x": -70.0,
        "y": 57.3
      },
      "rotationRange": [
        -50,
        45
      ],
      "role": "elbow",
      "side": "r"
    }
  ]
} as const;
export default rig;
