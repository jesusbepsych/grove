const rig = {
  "character": "flick",
  "version": 1,
  "naturalFacing": "right",
  "referenceNote": "Original flick.webp (already facing right)",
  "coordinateSystem": {
    "origin": "root pivot at feet midpoint (ground contact) in character local space; +x right (facing direction), +y down",
    "units": "px",
    "rotation": "degrees, positive = clockwise in canvas coordinates (y-down)",
    "assemblyRule": "worldPos(part) = worldPos(parent) + rotate(part.restOffset, parent.worldAngle); worldAngle(part) = parent.worldAngle + localAngle(part); draw part with part.pivot placed at worldPos(part), sorted ascending by zOrder"
  },
  "assembledSize": {
    "width": 280,
    "height": 493,
    "targetHeightPx": 512,
    "recommendedInAppScale": 0.5193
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
      "cash_fan"
    ]
  ],
  "parts": [
    {
      "id": "coat_tail_1",
      "file": "parts/coat_tail_1.png",
      "parent": "torso",
      "zOrder": 15,
      "width": 103,
      "height": 137,
      "pivot": {
        "x": 86.5,
        "y": 19.8
      },
      "restOffset": {
        "x": -9.0,
        "y": -93.6
      },
      "rotationRange": [
        -25,
        25
      ],
      "role": "chain_coat",
      "side": "center"
    },
    {
      "id": "coat_tail_2",
      "file": "parts/coat_tail_2.png",
      "parent": "coat_tail_1",
      "zOrder": 14,
      "width": 163,
      "height": 145,
      "pivot": {
        "x": 105.0,
        "y": 24.8
      },
      "restOffset": {
        "x": -59.5,
        "y": 92.0
      },
      "rotationRange": [
        -35,
        35
      ],
      "role": "chain_coat",
      "side": "center"
    },
    {
      "id": "upper_leg_l",
      "file": "parts/upper_leg_l.png",
      "parent": "torso",
      "zOrder": 22,
      "width": 73,
      "height": 157,
      "pivot": {
        "x": 30.7,
        "y": 14.4
      },
      "restOffset": {
        "x": 18.0,
        "y": -21.6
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
      "width": 88,
      "height": 141,
      "pivot": {
        "x": 21.1,
        "y": 12.6
      },
      "restOffset": {
        "x": 21.6,
        "y": 119.3
      },
      "rotationRange": [
        -15,
        70
      ],
      "role": "knee",
      "side": "l"
    },
    {
      "id": "upper_leg_r",
      "file": "parts/upper_leg_r.png",
      "parent": "torso",
      "zOrder": 26,
      "width": 65,
      "height": 158,
      "pivot": {
        "x": 36.4,
        "y": 14.4
      },
      "restOffset": {
        "x": -5.4,
        "y": -21.6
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
      "zOrder": 25,
      "width": 92,
      "height": 148,
      "pivot": {
        "x": 22.1,
        "y": 12.6
      },
      "restOffset": {
        "x": -18.0,
        "y": 120.1
      },
      "rotationRange": [
        -15,
        70
      ],
      "role": "knee",
      "side": "r"
    },
    {
      "id": "upper_arm_l",
      "file": "parts/upper_arm_l.png",
      "parent": "torso",
      "zOrder": 28,
      "width": 58,
      "height": 104,
      "pivot": {
        "x": 37.1,
        "y": 14.4
      },
      "restOffset": {
        "x": 32.4,
        "y": -124.2
      },
      "rotationRange": [
        -65,
        65
      ],
      "role": "shoulder",
      "side": "l"
    },
    {
      "id": "forearm_l",
      "file": "parts/forearm_l.png",
      "parent": "upper_arm_l",
      "zOrder": 29,
      "width": 96,
      "height": 113,
      "pivot": {
        "x": 14.4,
        "y": 88.1
      },
      "restOffset": {
        "x": -14.4,
        "y": 74.9
      },
      "rotationRange": [
        -75,
        50
      ],
      "role": "elbow",
      "side": "l"
    },
    {
      "id": "head",
      "file": "parts/head.png",
      "parent": "torso",
      "zOrder": 42,
      "width": 102,
      "height": 148,
      "pivot": {
        "x": 44.9,
        "y": 127.3
      },
      "restOffset": {
        "x": 3.6,
        "y": -133.2
      },
      "rotationRange": [
        -22,
        22
      ],
      "role": "head",
      "side": "center"
    },
    {
      "id": "torso",
      "file": "parts/torso.png",
      "parent": "root",
      "zOrder": 50,
      "width": 155,
      "height": 167,
      "pivot": {
        "x": 77.5,
        "y": 147.0
      },
      "restOffset": {
        "x": 0,
        "y": -217.8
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
      "zOrder": 68,
      "width": 62,
      "height": 110,
      "pivot": {
        "x": 39.7,
        "y": 14.4
      },
      "restOffset": {
        "x": -34.2,
        "y": -127.8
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
      "zOrder": 70,
      "width": 87,
      "height": 122,
      "pivot": {
        "x": 14.4,
        "y": 95.2
      },
      "restOffset": {
        "x": -14.4,
        "y": 81.4
      },
      "rotationRange": [
        -75,
        50
      ],
      "role": "elbow",
      "side": "r"
    },
    {
      "id": "cash_fan",
      "file": "parts/cash_fan.png",
      "parent": "forearm_r",
      "zOrder": 69,
      "width": 77,
      "height": 80,
      "pivot": {
        "x": 20.0,
        "y": 64.0
      },
      "restOffset": {
        "x": 64.4,
        "y": -48.8
      },
      "rotationRange": [
        -28,
        28
      ],
      "role": "chain_prop",
      "side": "r"
    }
  ]
} as const;
export default rig;
