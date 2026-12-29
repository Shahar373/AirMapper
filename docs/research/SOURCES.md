# Sources

All sources were accessed on 2026-12-28 unless noted. Other documents cite the IDs below.

**Evidence grades**

| Grade | Meaning |
|---|---|
| A | Official manufacturer, vendor or standards documentation |
| B | Peer-reviewed paper or reference source code |
| C | Statement by a product developer in a public forum |
| D | User report or community documentation |
| E | Secondary summary, reseller or blog |
| T | Test run in this project (Linux container, no aircraft) |

## DJI

| ID | Source | Version | Grade |
|---|---|---|---|
| DJI-1 | [Mavic Air 2 User Manual](https://www.lensrentals.com/product-assets/d228e996-cd0e-45b2-9120-e5698bb0a638/Mavic_Air_2_User_Manual_v1.6_enI.pdf) (copy hosted by a rental company; DJI's own v1.6 link returned 403) | v1.6, 2021-05 | A |
| DJI-2 | [Mavic Air 2 User Manual](https://dl.djicdn.com/downloads/Mavic_Air_2/20200511/Mavic_Air_2_User_Manual_v1.0_en.pdf) | v1.0, 2020-05 | A |
| DJI-3 | [Mavic Air 2 support page: specs and FAQ](https://www.dji.com/support/product/mavic-air-2) | live page | A |
| DJI-4 | [Mobile SDK V4 Android: waypoint mission](https://developer.dji.com/api-reference/android-api/Components/Missions/DJIWaypointMission.html), [flight controller](https://developer.dji.com/api-reference/android-api/Components/FlightController/DJIFlightController.html), [camera settings](https://developer.dji.com/api-reference/android-api/Components/Camera/DJICamera_DJICameraSettingsDef.html) | MSDK 4.18 | A |
| DJI-5 | [Zenmuse P1 FAQ](https://enterprise.dji.com/zenmuse-p1/faq), [Smart Oblique Capture](https://enterprise-insights.dji.com/blog/smart-oblique-capture), [Matrice 4 FAQ](https://enterprise.dji.com/matrice-4-series/faq) | live pages | A |

## Litchi

| ID | Source | Version | Grade |
|---|---|---|---|
| LIT-1 | [Litchi for DJI Drones guide](https://flylitchi.com/help/litchi-for-dji-drones) | live page | A |
| LIT-2 | [Litchi changelog](https://flylitchi.com/whats-new) | to 2026-12 | A |
| LIT-3 | [Legacy Mission Hub closure](https://flylitchi.com/help/legacy-mission-hub) | live page | A |
| LIT-4 | [Forum topic 28882](https://forum.flylitchi.com/t/28882): Litchi developer on one photo per waypoint without stopping, asked for a Mavic 2 | 2026-12-10 | C |
| LIT-5 | [LitchiUtilities CSV description](https://www.litchiutilities.com/docs/litchiCsv.php) by Wes Barris | live page | D |
| LIT-6 | [OpenDroneKit Litchi CSV reference](https://opendronekit.com/formats/litchi-csv) | live page | D |
| LIT-7 | Forum topics on Mavic Air 2 and Virtual Stick: [2637](https://forum.flylitchi.com/t/2637), [1238](https://forum.flylitchi.com/t/1238), [3438](https://forum.flylitchi.com/t/3438), [10472](https://forum.flylitchi.com/t/10472), [22462](https://forum.flylitchi.com/t/22462), [3444](https://forum.flylitchi.com/t/3444), [6136](https://forum.flylitchi.com/t/6136), [3118](https://forum.flylitchi.com/t/3118) | 2021-2026 | D |
| LIT-8 | Forum topics on path mode, gimbal and intervals: [6608](https://forum.flylitchi.com/t/6608), [1912](https://forum.flylitchi.com/t/1912), [12646](https://forum.flylitchi.com/t/12646), [28445](https://forum.flylitchi.com/t/28445), [1947](https://forum.flylitchi.com/t/1947), [3725](https://forum.flylitchi.com/t/3725), [11597](https://forum.flylitchi.com/t/11597), [9974](https://forum.flylitchi.com/t/9974), [27728](https://forum.flylitchi.com/t/27728) | mixed | D |
| LIT-9 | Mission size and missed photos: [26355](https://forum.flylitchi.com/t/crash-rc2-when-more-than-70-waypoints/26355), [4078](https://forum.flylitchi.com/t/new-10-000-waypoints/4078), [9974](https://forum.flylitchi.com/t/photo-internal-not-producing-the-expected-number-of-photos/9974), [28578](https://forum.flylitchi.com/t/lichi-hub-waypoint-flight-pictures-at-wrong-spots/28578), [28528](https://forum.flylitchi.com/t/images-not-captured-at-waypoint/28528), [23655](https://forum.flylitchi.com/t/waypoint-mission-takes-photos-at-most-waypoints-but-not-all/23655), [4681](https://forum.flylitchi.com/t/photo-capture-interval-in-waypoint-mission/4681); [DJI forum 221255](https://forum.dji.com/thread-221255-1-1.html) | read 2026-12 | D |

## Camera behaviour and processing

| ID | Source | Grade |
|---|---|---|
| CAM-1 | [ODM rolling-shutter database](https://github.com/OpenDroneMap/ODM/blob/master/opendm/rollingshutter.py) and [calibration method](https://github.com/OpenDroneMap/RSCalibration) | B |
| CAM-2 | ODM community topic 7321, 48 MP Mavic Air 2 discussion (community.opendronemap.org) | D |
| CAM-3 | Dronelink community posts 1500000544042 and 6339476954003 (support.dronelink.com, read through its public help-centre API) | C/D |
| CAM-4 | MavicPilots thread 123647, FC3170 sensor size. Only the search excerpt was readable | D |
| ODM-1 | [ODM flying tutorials](https://docs.opendronemap.org/tutorials/) | A |
| PIX-1 | [Pix4D image acquisition](https://support.pix4d.com/hc/en-us/articles/115002471546) | A |
| QGC-1 | [QGroundControl survey pattern](https://docs.qgroundcontrol.com/master/en/qgc-user-guide/plan_view/pattern_survey.html) | A |

## Papers (records checked in Crossref; grade B)

| ID | Paper |
|---|---|
| P-1 | James and Robson 2014, mitigating systematic error in UAV topographic models. [10.1002/esp.3609](https://doi.org/10.1002/esp.3609) |
| P-2 | Nesbit and Hugenholtz 2019, oblique images and SfM accuracy. [10.3390/rs11030239](https://doi.org/10.3390/rs11030239) |
| P-3 | Roncella and Forlani 2021, UAV block geometry design. [10.3390/s21186090](https://doi.org/10.3390/s21186090) |
| P-4 | Di Franco and Buttazzo 2015, energy-aware coverage path planning. [10.1109/icarsc.2015.17](https://doi.org/10.1109/icarsc.2015.17); 2016 extension [10.1007/s10846-016-0348-x](https://doi.org/10.1007/s10846-016-0348-x) |
| P-5 | Roberts et al. 2017, submodular trajectory optimisation for aerial 3D scanning. [10.1109/iccv.2017.569](https://doi.org/10.1109/iccv.2017.569) |
| P-6 | Hepp et al. 2018, Plan3D. [10.1145/3233794](https://doi.org/10.1145/3233794) |
| P-7 | Smith et al. 2018, aerial path planning for urban reconstruction. [10.1145/3272127.3275010](https://doi.org/10.1145/3272127.3275010) |
| P-8 | Zhou et al. 2020, offsite aerial path planning. [10.1145/3414685.3417791](https://doi.org/10.1145/3414685.3417791) |
| P-9 | Furukawa and Hernandez 2015, multi-view stereo tutorial. [10.1561/0600000052](https://doi.org/10.1561/0600000052) |
| P-10 | Vacca et al. 2017, oblique images in urban 3D. [10.3390/ijgi6120393](https://doi.org/10.3390/ijgi6120393) |
| P-11 | Rupnik et al. 2015, aerial multi-camera systems. [10.1016/j.isprsjprs.2014.12.020](https://doi.org/10.1016/j.isprsjprs.2014.12.020) |
| P-12 | Cabreira et al. 2019, survey of UAV coverage path planning. [10.3390/drones3010004](https://doi.org/10.3390/drones3010004) |
| P-13 | Torres et al. 2016, coverage of convex and non-convex areas. [10.1016/j.eswa.2016.02.007](https://doi.org/10.1016/j.eswa.2016.02.007) |
| P-14 | Vasquez-Gomez et al. 2019, coverage of disjoint areas. [10.1007/s10846-019-01024-y](https://doi.org/10.1007/s10846-019-01024-y) |
| P-15 | Vautherin et al. 2016, photogrammetric accuracy with rolling shutter. [10.5194/isprsannals-iii-3-139-2016](https://doi.org/10.5194/isprsannals-iii-3-139-2016) |
| P-16 | Zeng et al. 2019, rotary-wing UAV energy. [10.1109/twc.2019.2902559](https://doi.org/10.1109/twc.2019.2902559) |
| P-17 | Rodrigues et al. 2021, in-flight energy dataset (Matrice 100). [10.1038/s41597-021-00930-x](https://doi.org/10.1038/s41597-021-00930-x) |
| P-18 | Zhang et al. 2021, energy models for delivery drones. [10.1016/j.trd.2020.102668](https://doi.org/10.1016/j.trd.2020.102668) |
| P-19 | Abeywickrama et al. 2018, UAV energy measurements. [10.1109/access.2018.2875040](https://doi.org/10.1109/access.2018.2875040) |
| P-20 | [arXiv 2402.10529](https://arxiv.org/abs/2402.10529), energy-aware coverage with optimal speed; preprint |

Most papers were read as abstracts or open text excerpts. They support general conclusions, not Mavic Air 2 numbers.

## GIS and regulation

| ID | Source | Grade |
|---|---|---|
| GIS-1 | [OSM tile usage policy](https://operations.osmfoundation.org/policies/tiles/) | A |
| GIS-2 | [OpenFreeMap](https://openfreemap.org/) and its terms (updated 2026-12-19) | A |
| GIS-3 | [Petah Tikva open-data portal](https://muni-petah-tikva.opendata.arcgis.com/) and its ArcGIS item metadata | A |
| GIS-4 | [Copernicus DEM GLO-30 on AWS](https://registry.opendata.aws/copernicus-dem/) | A |
| GIS-5 | [Terrain Tiles on AWS](https://registry.opendata.aws/terrain-tiles/) | A |
| GIS-6 | [GEM-15 catalogue entry](https://developers.google.com/earth-engine/datasets/catalog/projects_climate-and-sustainability_assets_gem-15_v1_1) | A |
| GIS-7 | streamterrain.com comparison of GEM-15, FABDEM and GLO-30 | E |
| GIS-8 | [GlobalBuildingAtlas](https://github.com/zhu-xlab/GlobalBuildingAtlas) | B |
| GIS-9 | [EPSG:2039 definition](https://epsg.io/2039.proj4) | A |
| REG-1 | [English summary of Israeli recreational drone rules](https://www.isradrone.com/en/news/israel-recreational-drone-rules) | E |

## Project tests

| ID | Test | Location |
|---|---|---|
| T-1 | `file://` tests in headless Chromium 159 on Linux | `prototypes/file-protocol/results/` |
| T-2 | Numeric reference models | `prototypes/reference-models/` |
| T-3 | CSV fixture structure checks | `fixtures/litchi/` |
| T-4 | HTTP probes of map services with `Origin: null` | results are quoted in `GIS_SOURCES.md` |

## Access limitations

- `web.archive.org`, some DJI download links, MavicPilots, PhantomPilots and DPReview could not be read directly.
- DroneDeploy and UgCS help pages returned almost no text. No claim here depends on them.
- The MSDK statement that waypoint missions exclude the Mavic Air 2 was found through search excerpts of the SDK reference and forum discussion, not as a saved verbatim quote.
- The Overpass API could not be reached from the test environment. Its status is unverified, not negative.
- The official Hebrew text of the Israeli regulations was not retrieved.
- No aircraft, controller, Android device or Litchi installation was available.
