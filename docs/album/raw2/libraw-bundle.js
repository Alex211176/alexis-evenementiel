// node_modules/typed-cstruct/dist/alignment.js
function alignment(builder) {
  return builder.alignment ?? builder.size;
}

// node_modules/typed-cstruct/dist/utils.js
var big = "big";
function view(buf) {
  return new DataView(buf.buffer);
}
function readU8(opts) {
  return view(opts.buf).getUint8(opts.offset || 0);
}
function writeU8(value, opts) {
  view(opts.buf).setUint8(opts.offset || 0, value);
}
function readI8(opts) {
  return view(opts.buf).getInt8(opts.offset || 0);
}
function writeI8(value, opts) {
  view(opts.buf).setInt8(opts.offset || 0, value);
}
function readU16(opts) {
  return view(opts.buf).getUint16(opts.offset || 0, opts.endian !== big);
}
function writeU16(value, opts) {
  view(opts.buf).setUint16(opts.offset || 0, value, opts.endian !== big);
}
function readI16(opts) {
  return view(opts.buf).getInt16(opts.offset || 0, opts.endian !== big);
}
function writeI16(value, opts) {
  view(opts.buf).setInt16(opts.offset || 0, value, opts.endian !== big);
}
function readU32(opts) {
  return view(opts.buf).getUint32(opts.offset || 0, opts.endian !== big);
}
function writeU32(value, opts) {
  view(opts.buf).setUint32(opts.offset || 0, value, opts.endian !== big);
}
function readI32(opts) {
  return view(opts.buf).getInt32(opts.offset || 0, opts.endian !== big);
}
function writeI32(value, opts) {
  view(opts.buf).setInt32(opts.offset || 0, value, opts.endian !== big);
}
function readU64(opts) {
  return view(opts.buf).getBigUint64(opts.offset || 0, opts.endian !== big);
}
function writeU64(value, opts) {
  view(opts.buf).setBigUint64(opts.offset || 0, value, opts.endian !== big);
}
function readI64(opts) {
  return view(opts.buf).getBigInt64(opts.offset || 0, opts.endian !== big);
}
function writeI64(value, opts) {
  view(opts.buf).setBigInt64(opts.offset || 0, value, opts.endian !== big);
}
function readF32(opts) {
  return view(opts.buf).getFloat32(opts.offset || 0, opts.endian !== big);
}
function writeF32(value, opts) {
  view(opts.buf).setFloat32(opts.offset || 0, value, opts.endian !== big);
}
function readF64(opts) {
  return view(opts.buf).getFloat64(opts.offset || 0, opts.endian !== big);
}
function writeF64(value, opts) {
  view(opts.buf).setFloat64(opts.offset || 0, value, opts.endian !== big);
}

// node_modules/typed-cstruct/dist/builders/utils.js
function ptr(builder) {
  const read = (opts) => {
    const p = readU32(opts);
    if (p === 0)
      return null;
    return builder.read({ ...opts, offset: p }, {});
  };
  const write = builder.write ? (value, opts) => {
    if (value === null)
      throw new Error("Cannot write null pointer");
    const p = readU32(opts);
    if (p === 0)
      throw new Error("Cannot write to null pointer");
    builder.write?.(value, { ...opts, offset: p }, {});
  } : void 0;
  const proxy = builder.proxy ? (opts) => {
    const p = readU32(opts);
    if (p === 0)
      return null;
    return builder.proxy?.({ ...opts, offset: p }, {}) ?? null;
  } : void 0;
  return { size: 4, read, write, proxy };
}
function padding(size) {
  return { size, alignment: 1, read: () => void 0 };
}

// node_modules/typed-cstruct/dist/builders/struct.js
var Struct = class _Struct {
  fields;
  #alignment;
  #size;
  constructor(fields) {
    this.fields = fields;
    this.#alignment = Math.max(1, ...this.fields.map((f) => alignment(f.builder)));
    this.#size = paddingToSize(this.#internalSize, this.#alignment);
  }
  get size() {
    return this.#size;
  }
  get alignment() {
    return this.#alignment;
  }
  get #internalSize() {
    const lastField = this.fields[this.fields.length - 1];
    if (!lastField)
      return 0;
    return lastField.offset + lastField.builder.size;
  }
  // Add field
  field(name, builder) {
    const offset = paddingToSize(this.#internalSize, alignment(builder));
    return new _Struct([...this.fields, { name, builder, offset }]);
  }
  padding(size) {
    this.fields.push({
      name: "\0",
      builder: padding(size),
      offset: this.#internalSize
    });
    return this;
  }
  override(name, builder) {
    const fields = this.fields.reduce((acc, f) => {
      const prev = acc.at(-1);
      const offset = prev ? prev.offset + prev.builder.size : 0;
      acc.push(f.name === name ? { name, builder, offset } : { ...f, offset });
      return acc;
    }, []);
    return new _Struct(fields);
  }
  // Accessor
  #proxy(opts, useProxy = false) {
    const { buf, offset = 0, endian = "little" } = opts;
    const self = this;
    const base = Object.fromEntries(self.fields.map((f) => [f.name, true]));
    const ret = new Proxy(base, {
      get(_, prop) {
        if (typeof prop !== "string")
          return void 0;
        const field = self.fields.find((f) => f.name === prop);
        if (!field)
          return void 0;
        if (useProxy && typeof field.builder.proxy === "function") {
          return field.builder.proxy({ buf, offset: offset + field.offset, endian }, ret);
        }
        return field.builder.read({ buf, offset: offset + field.offset, endian }, ret);
      },
      set(_, prop, value) {
        if (typeof prop !== "string")
          return false;
        const field = self.fields.find((f) => f.name === prop);
        if (!field)
          return false;
        if (typeof field.builder.write !== "function")
          return false;
        field.builder.write(value, { buf, offset: offset + field.offset, endian }, ret);
        return true;
      }
    });
    return ret;
  }
  proxy(opts) {
    return this.#proxy(opts, true);
  }
  read(opts) {
    const proxy = this.#proxy(opts);
    const ret = Object.fromEntries(Object.entries(proxy));
    return ret;
  }
  write(value, opts) {
    const proxy = this.#proxy(opts);
    for (const key of this.fields.map((f) => f.name)) {
      proxy[key] = value[key];
    }
  }
};
function paddingToSize(size, alignment2) {
  const remainder = size % alignment2;
  if (remainder === 0)
    return size;
  return size + (alignment2 - remainder);
}

// node_modules/typed-cstruct/dist/builders/array.js
function sizedArray(builder, size) {
  const proxy = (opts, _, useProxy = true) => {
    return new Proxy(Array.from({ length: size }), {
      get(target, prop) {
        const defaultValue = Reflect.get(target, prop);
        if (defaultValue !== void 0 || typeof prop === "symbol")
          return defaultValue;
        const index = Number(prop);
        if (index < 0 || size <= index)
          return void 0;
        const { offset = 0 } = opts;
        if (useProxy && typeof builder.proxy === "function") {
          return builder.proxy({ ...opts, offset: offset + index * builder.size }, {});
        }
        return builder.read({ ...opts, offset: offset + index * builder.size }, {});
      },
      set(_2, prop, value) {
        if (typeof prop === "symbol")
          return false;
        const index = Number(prop);
        if (!Number.isFinite(index))
          return false;
        const { offset = 0 } = opts;
        if (typeof builder.write !== "function")
          return false;
        builder.write?.(value, { ...opts, offset: offset + index * builder.size }, {});
        return true;
      }
    });
  };
  return {
    size: size * builder.size,
    proxy,
    read(opts, ctx) {
      return proxy(opts, ctx, false).slice();
    },
    write(value, opts, ctx) {
      if (typeof builder.write !== "function")
        return;
      const { offset = 0 } = opts;
      for (let i = 0; i < size; i++) {
        builder.write(value[i], { ...opts, offset: offset + i * builder.size }, ctx);
      }
    }
  };
}
function pointerArrayFromLengthField(builder, fieldName) {
  return {
    size: 4,
    read(opts, ctx) {
      const ptr2 = readU32(opts);
      const size = ctx[fieldName];
      return Array.from({ length: size }, (_, i) => builder.read({ ...opts, offset: ptr2 + i * builder.size }, {}));
    }
  };
}

// node_modules/typed-cstruct/dist/builders/num.js
var u8 = {
  size: 1,
  read: readU8,
  write: writeU8
};
var i8 = {
  size: 1,
  read: readI8,
  write: writeI8
};
var u16 = {
  size: 2,
  read: readU16,
  write: writeU16
};
var i16 = {
  size: 2,
  read: readI16,
  write: writeI16
};
var u32 = {
  size: 4,
  read: readU32,
  write: writeU32
};
var i32 = {
  size: 4,
  read: readI32,
  write: writeI32
};
var u64 = {
  size: 8,
  read: readU64,
  write: writeU64
};
var i64 = {
  size: 8,
  read: readI64,
  write: writeI64
};
var f32 = {
  size: 4,
  read: readF32,
  write: writeF32
};
var f64 = {
  size: 8,
  read: readF64,
  write: writeF64
};
function enumLike(realType, variants) {
  return {
    size: realType.size,
    read(opts, ctx) {
      const value = realType.read(opts, ctx);
      const variant = Object.entries(variants).find(([_, v]) => v === value)?.[0];
      if (variant === void 0) {
        throw new Error(`Unknown enum value: ${value}`);
      }
      return variant;
    },
    write(value, opts, ctx) {
      const variant = variants[value];
      if (variant === void 0) {
        throw new Error(`Unknown enum variant: ${String(value)}`);
      }
      return realType.write?.(variant, opts, ctx);
    }
  };
}

// node_modules/typed-cstruct/dist/builders/string.js
var defaultDecode = (buf) => new TextDecoder().decode(buf);
var defaultEncode = (val) => new TextEncoder().encode(val);
function charPointerAsString(decode) {
  return {
    size: 4,
    read(opts) {
      const ptr2 = readU32(opts);
      const zeorIndex = opts.buf.indexOf(0, ptr2);
      return (decode ?? defaultDecode)(opts.buf.slice(ptr2, zeorIndex));
    }
  };
}
function sizedCharArrayAsString(size, options = {}) {
  const { nullTermination = true, decode = defaultDecode, encode = defaultEncode } = options;
  return {
    size,
    read(opts) {
      const { buf, offset = 0 } = opts;
      const end = nullTermination ? buf.indexOf(0, offset) : offset + size;
      return (decode ?? defaultDecode)(buf.slice(offset, end));
    },
    write(value, opts) {
      const { buf, offset = 0 } = opts;
      const encoded = (encode ?? defaultEncode)(value);
      for (let i = 0; i < size; i++) {
        buf[offset + i] = i < encoded.length ? encoded[i] : 0;
      }
    }
  };
}

// node_modules/typed-cstruct/dist/index.js
var Struct2 = class extends Struct {
  constructor() {
    super([]);
  }
};

// dist/libraw-types.js
function LibRaw_image_formats() {
  return enumLike(u32, {
    LIBRAW_IMAGE_BITMAP: 2,
    LIBRAW_IMAGE_H265: 4,
    LIBRAW_IMAGE_JPEG: 1,
    LIBRAW_IMAGE_JPEGXL: 3
  });
}
function LibRaw_thumbnail_formats() {
  return enumLike(u32, {
    LIBRAW_THUMBNAIL_BITMAP: 2,
    LIBRAW_THUMBNAIL_BITMAP16: 3,
    LIBRAW_THUMBNAIL_H265: 6,
    LIBRAW_THUMBNAIL_JPEG: 1,
    LIBRAW_THUMBNAIL_JPEGXL: 7,
    LIBRAW_THUMBNAIL_LAYER: 4,
    LIBRAW_THUMBNAIL_ROLLEI: 5,
    LIBRAW_THUMBNAIL_UNKNOWN: 0
  });
}
function UINT64() {
  return u64;
}
function libraw_afinfo_item_t() {
  return new Struct2().field("AFInfoData_tag", u32).field("AFInfoData_order", i16).field("AFInfoData_version", u32).field("AFInfoData_length", u32).field("AFInfoData", ptr(uchar()));
}
function libraw_area_t() {
  return new Struct2().field("t", i16).field("l", i16).field("b", i16).field("r", i16);
}
function libraw_canon_makernotes_t() {
  return new Struct2().field("ColorDataVer", i32).field("ColorDataSubVer", i32).field("SpecularWhiteLevel", i32).field("NormalWhiteLevel", i32).field("ChannelBlackLevel", sizedArray(i32, 4)).field("AverageBlackLevel", i32).field("multishot", sizedArray(u32, 4)).field("MeteringMode", i16).field("SpotMeteringMode", i16).field("FlashMeteringMode", uchar()).field("FlashExposureLock", i16).field("ExposureMode", i16).field("AESetting", i16).field("ImageStabilization", i16).field("FlashMode", i16).field("FlashActivity", i16).field("FlashBits", i16).field("ManualFlashOutput", i16).field("FlashOutput", i16).field("FlashGuideNumber", i16).field("ContinuousDrive", i16).field("SensorWidth", i16).field("SensorHeight", i16).field("AFMicroAdjMode", i32).field("AFMicroAdjValue", f32).field("MakernotesFlip", i16).field("AutoRotateMode", i16).field("RecordMode", i16).field("SRAWQuality", i16).field("wbi", u32).field("RF_lensID", i16).field("AutoLightingOptimizer", i32).field("HighlightTonePriority", i32).field("Quality", i16).field("CanonLog", i32).field("DefaultCropAbsolute", libraw_area_t()).field("RecommendedImageArea", libraw_area_t()).field("LeftOpticalBlack", libraw_area_t()).field("UpperOpticalBlack", libraw_area_t()).field("ActiveArea", libraw_area_t()).field("ISOgain", sizedArray(i16, 2));
}
function libraw_dnglens_t() {
  return new Struct2().field("MinFocal", f32).field("MaxFocal", f32).field("MaxAp4MinFocal", f32).field("MaxAp4MaxFocal", f32);
}
function libraw_fuji_info_t() {
  return new Struct2().field("ExpoMidPointShift", f32).field("DynamicRange", ushort()).field("FilmMode", ushort()).field("DynamicRangeSetting", ushort()).field("DevelopmentDynamicRange", ushort()).field("AutoDynamicRange", ushort()).field("DRangePriority", ushort()).field("DRangePriorityAuto", ushort()).field("DRangePriorityFixed", ushort()).field("FujiModel", sizedArray(u8, 33)).field("FujiModel2", sizedArray(u8, 33)).field("BrightnessCompensation", f32).field("FocusMode", ushort()).field("AFMode", ushort()).field("FocusPixel", sizedArray(ushort(), 2)).field("PrioritySettings", ushort()).field("FocusSettings", u32).field("AF_C_Settings", u32).field("FocusWarning", ushort()).field("ImageStabilization", sizedArray(ushort(), 3)).field("FlashMode", ushort()).field("WB_Preset", ushort()).field("ShutterType", ushort()).field("ExrMode", ushort()).field("Macro", ushort()).field("Rating", u32).field("CropMode", ushort()).field("SerialSignature", sizedArray(u8, 13)).field("SensorID", sizedArray(u8, 5)).field("RAFVersion", sizedArray(u8, 5)).field("RAFDataGeneration", i32).field("RAFDataVersion", ushort()).field("isTSNERDTS", i32).field("DriveMode", i16).field("BlackLevel", sizedArray(ushort(), 9)).field("RAFData_ImageSizeTable", sizedArray(u32, 32)).field("AutoBracketing", i32).field("SequenceNumber", i32).field("SeriesLength", i32).field("PixelShiftOffset", sizedArray(f32, 2)).field("ImageCount", i32);
}
function libraw_gps_info_t() {
  return new Struct2().field("latitude", sizedArray(f32, 3)).field("longitude", sizedArray(f32, 3)).field("gpstimestamp", sizedArray(f32, 3)).field("altitude", f32).field("altref", u8).field("latref", u8).field("longref", u8).field("gpsstatus", u8).field("gpsparsed", u8);
}
function libraw_hasselblad_makernotes_t() {
  return new Struct2().field("BaseISO", i32).field("Gain", f64).field("Sensor", sizedArray(u8, 8)).field("SensorUnit", sizedArray(u8, 64)).field("HostBody", sizedArray(u8, 64)).field("SensorCode", i32).field("SensorSubCode", i32).field("CoatingCode", i32).field("uncropped", i32).field("CaptureSequenceInitiator", sizedArray(u8, 32)).field("SensorUnitConnector", sizedArray(u8, 64)).field("format", i32).field("nIFD_CM", sizedArray(i32, 2)).field("RecommendedCrop", sizedArray(i32, 2)).field("mnColorMatrix", sizedArray(sizedArray(f64, 3), 4));
}
function libraw_imgother_t() {
  return new Struct2().field("iso_speed", f32).field("shutter", f32).field("aperture", f32).field("focal_len", f32).field("timestamp", time_t()).field("shot_order", u32).field("gpsdata", sizedArray(u32, 32)).field("parsed_gps", libraw_gps_info_t()).field("desc", sizedArray(u8, 512)).field("artist", sizedArray(u8, 64)).field("analogbalance", sizedArray(f32, 4));
}
function libraw_iparams_t() {
  return new Struct2().field("guard", sizedArray(u8, 4)).field("make", sizedArray(u8, 64)).field("model", sizedArray(u8, 64)).field("software", sizedArray(u8, 64)).field("normalized_make", sizedArray(u8, 64)).field("normalized_model", sizedArray(u8, 64)).field("maker_index", u32).field("raw_count", u32).field("dng_version", u32).field("is_foveon", u32).field("colors", i32).field("filters", u32).field("xtrans", sizedArray(sizedArray(u8, 6), 6)).field("xtrans_abs", sizedArray(sizedArray(u8, 6), 6)).field("cdesc", sizedArray(u8, 5)).field("xmplen", u32).field("xmpdata", ptr(u8));
}
function libraw_kodak_makernotes_t() {
  return new Struct2().field("BlackLevelTop", ushort()).field("BlackLevelBottom", ushort()).field("offset_left", i16).field("offset_top", i16).field("clipBlack", ushort()).field("clipWhite", ushort()).field("romm_camDaylight", sizedArray(sizedArray(f32, 3), 3)).field("romm_camTungsten", sizedArray(sizedArray(f32, 3), 3)).field("romm_camFluorescent", sizedArray(sizedArray(f32, 3), 3)).field("romm_camFlash", sizedArray(sizedArray(f32, 3), 3)).field("romm_camCustom", sizedArray(sizedArray(f32, 3), 3)).field("romm_camAuto", sizedArray(sizedArray(f32, 3), 3)).field("val018percent", ushort()).field("val100percent", ushort()).field("val170percent", ushort()).field("MakerNoteKodak8a", i16).field("ISOCalibrationGain", f32).field("AnalogISO", f32);
}
function libraw_lensinfo_t() {
  return new Struct2().field("MinFocal", f32).field("MaxFocal", f32).field("MaxAp4MinFocal", f32).field("MaxAp4MaxFocal", f32).field("EXIF_MaxAp", f32).field("LensMake", sizedArray(u8, 128)).field("Lens", sizedArray(u8, 128)).field("LensSerial", sizedArray(u8, 128)).field("InternalLensSerial", sizedArray(u8, 128)).field("FocalLengthIn35mmFormat", ushort()).field("nikon", libraw_nikonlens_t()).field("dng", libraw_dnglens_t()).field("makernotes", libraw_makernotes_lens_t());
}
function libraw_makernotes_lens_t() {
  return new Struct2().field("LensID", UINT64()).field("Lens", sizedArray(u8, 128)).field("LensFormat", ushort()).field("LensMount", ushort()).field("CamID", UINT64()).field("CameraFormat", ushort()).field("CameraMount", ushort()).field("body", sizedArray(u8, 64)).field("FocalType", i16).field("LensFeatures_pre", sizedArray(u8, 16)).field("LensFeatures_suf", sizedArray(u8, 16)).field("MinFocal", f32).field("MaxFocal", f32).field("MaxAp4MinFocal", f32).field("MaxAp4MaxFocal", f32).field("MinAp4MinFocal", f32).field("MinAp4MaxFocal", f32).field("MaxAp", f32).field("MinAp", f32).field("CurFocal", f32).field("CurAp", f32).field("MaxAp4CurFocal", f32).field("MinAp4CurFocal", f32).field("MinFocusDistance", f32).field("FocusRangeIndex", f32).field("LensFStops", f32).field("TeleconverterID", UINT64()).field("Teleconverter", sizedArray(u8, 128)).field("AdapterID", UINT64()).field("Adapter", sizedArray(u8, 128)).field("AttachmentID", UINT64()).field("Attachment", sizedArray(u8, 128)).field("FocalUnits", ushort()).field("FocalLengthIn35mmFormat", f32);
}
function libraw_makernotes_t() {
  return new Struct2().field("canon", libraw_canon_makernotes_t()).field("nikon", libraw_nikon_makernotes_t()).field("hasselblad", libraw_hasselblad_makernotes_t()).field("fuji", libraw_fuji_info_t()).field("olympus", libraw_olympus_makernotes_t()).field("sony", libraw_sony_info_t()).field("kodak", libraw_kodak_makernotes_t()).field("panasonic", libraw_panasonic_makernotes_t()).field("pentax", libraw_pentax_makernotes_t()).field("phaseone", libraw_p1_makernotes_t()).field("ricoh", libraw_ricoh_makernotes_t()).field("samsung", libraw_samsung_makernotes_t()).field("common", libraw_metadata_common_t());
}
function libraw_metadata_common_t() {
  return new Struct2().field("FlashEC", f32).field("FlashGN", f32).field("CameraTemperature", f32).field("SensorTemperature", f32).field("SensorTemperature2", f32).field("LensTemperature", f32).field("AmbientTemperature", f32).field("BatteryTemperature", f32).field("exifAmbientTemperature", f32).field("exifHumidity", f32).field("exifPressure", f32).field("exifWaterDepth", f32).field("exifAcceleration", f32).field("exifCameraElevationAngle", f32).field("real_ISO", f32).field("exifExposureIndex", f32).field("ColorSpace", ushort()).field("firmware", sizedArray(u8, 128)).field("ExposureCalibrationShift", f32).field("afdata", sizedArray(libraw_afinfo_item_t(), 4)).field("afcount", i32);
}
function libraw_nikon_makernotes_t() {
  return new Struct2().field("ExposureBracketValue", f64).field("ActiveDLighting", ushort()).field("ShootingMode", ushort()).field("ImageStabilization", sizedArray(uchar(), 7)).field("VibrationReduction", uchar()).field("VRMode", uchar()).field("FlashSetting", sizedArray(u8, 13)).field("FlashType", sizedArray(u8, 20)).field("FlashExposureCompensation", sizedArray(uchar(), 4)).field("ExternalFlashExposureComp", sizedArray(uchar(), 4)).field("FlashExposureBracketValue", sizedArray(uchar(), 4)).field("FlashMode", uchar()).field("FlashExposureCompensation2", i8).field("FlashExposureCompensation3", i8).field("FlashExposureCompensation4", i8).field("FlashSource", uchar()).field("FlashFirmware", sizedArray(uchar(), 2)).field("ExternalFlashFlags", uchar()).field("FlashControlCommanderMode", uchar()).field("FlashOutputAndCompensation", uchar()).field("FlashFocalLength", uchar()).field("FlashGNDistance", uchar()).field("FlashGroupControlMode", sizedArray(uchar(), 4)).field("FlashGroupOutputAndCompensation", sizedArray(uchar(), 4)).field("FlashColorFilter", uchar()).field("NEFCompression", ushort()).field("ExposureMode", i32).field("ExposureProgram", i32).field("nMEshots", i32).field("MEgainOn", i32).field("ME_WB", sizedArray(f64, 4)).field("AFFineTune", uchar()).field("AFFineTuneIndex", uchar()).field("AFFineTuneAdj", i8).field("LensDataVersion", u32).field("FlashInfoVersion", u32).field("ColorBalanceVersion", u32).field("key", uchar()).field("NEFBitDepth", sizedArray(ushort(), 4)).field("HighSpeedCropFormat", ushort()).field("SensorHighSpeedCrop", libraw_sensor_highspeed_crop_t()).field("SensorWidth", ushort()).field("SensorHeight", ushort()).field("Active_D_Lighting", ushort()).field("PictureControlVersion", u32).field("PictureControlName", sizedArray(u8, 20)).field("PictureControlBase", sizedArray(u8, 20)).field("ShotInfoVersion", u32).field("ShotInfoFirmware", sizedArray(u8, 9)).field("BurstTable_0x0056_len", u32).field("BurstTable_0x0056", ptr(uchar())).field("BurstTable_0x0056_ver", ushort()).field("BurstTable_0x0056_gid", ushort()).field("BurstTable_0x0056_fnum", uchar()).field("MakernotesFlip", i16).field("RollAngle", f64).field("PitchAngle", f64).field("YawAngle", f64);
}
function libraw_nikonlens_t() {
  return new Struct2().field("EffectiveMaxAp", f32).field("LensIDNumber", uchar()).field("LensFStops", uchar()).field("MCUVersion", uchar()).field("LensType", uchar());
}
function libraw_olympus_makernotes_t() {
  return new Struct2().field("CameraType2", sizedArray(u8, 6)).field("ValidBits", ushort()).field("tagX640", u32).field("tagX641", u32).field("tagX642", u32).field("tagX643", u32).field("tagX644", u32).field("tagX645", u32).field("tagX646", u32).field("tagX647", u32).field("tagX648", u32).field("tagX649", u32).field("tagX650", u32).field("tagX651", u32).field("tagX652", u32).field("tagX653", u32).field("SensorCalibration", sizedArray(i32, 2)).field("DriveMode", sizedArray(ushort(), 5)).field("ColorSpace", ushort()).field("FocusMode", sizedArray(ushort(), 2)).field("AutoFocus", ushort()).field("AFPoint", ushort()).field("AFAreas", sizedArray(u32, 64)).field("AFPointSelected", sizedArray(f64, 5)).field("AFResult", ushort()).field("AFFineTune", uchar()).field("AFFineTuneAdj", sizedArray(i16, 3)).field("SpecialMode", sizedArray(u32, 3)).field("ZoomStepCount", ushort()).field("FocusStepCount", ushort()).field("FocusStepInfinity", ushort()).field("FocusStepNear", ushort()).field("FocusDistance", f64).field("AspectFrame", sizedArray(ushort(), 4)).field("StackedImage", sizedArray(u32, 2)).field("isLiveND", uchar()).field("LiveNDfactor", u32).field("Panorama_mode", ushort()).field("Panorama_frameNum", ushort());
}
function libraw_p1_makernotes_t() {
  return new Struct2().field("Software", sizedArray(u8, 64)).field("SystemType", sizedArray(u8, 64)).field("FirmwareString", sizedArray(u8, 256)).field("SystemModel", sizedArray(u8, 64));
}
function libraw_panasonic_makernotes_t() {
  return new Struct2().field("Compression", ushort()).field("BlackLevelDim", ushort()).field("BlackLevel", sizedArray(f32, 8)).field("Multishot", u32).field("gamma", f32).field("HighISOMultiplier", sizedArray(i32, 3)).field("FocusStepNear", i16).field("FocusStepCount", i16).field("ZoomPosition", u32).field("LensManufacturer", u32);
}
function libraw_pentax_makernotes_t() {
  return new Struct2().field("DriveMode", sizedArray(uchar(), 4)).field("FocusMode", sizedArray(ushort(), 2)).field("AFPointSelected", sizedArray(ushort(), 2)).field("AFPointSelected_Area", ushort()).field("AFPointsInFocus_version", i32).field("AFPointsInFocus", u32).field("FocusPosition", ushort()).field("DynamicRangeExpansion", sizedArray(uchar(), 4)).field("AFAdjustment", i16).field("AFPointMode", uchar()).field("MultiExposure", uchar()).field("Quality", ushort());
}
function libraw_processed_image_t() {
  return new Struct2().field("type_", LibRaw_image_formats()).field("height", ushort()).field("width", ushort()).field("colors", ushort()).field("bits", ushort()).field("data_size", u32).field("data", sizedArray(u8, 1));
}
function libraw_ricoh_makernotes_t() {
  return new Struct2().field("AFStatus", ushort()).field("AFAreaXPosition", sizedArray(u32, 2)).field("AFAreaYPosition", sizedArray(u32, 2)).field("AFAreaMode", ushort()).field("SensorWidth", u32).field("SensorHeight", u32).field("CroppedImageWidth", u32).field("CroppedImageHeight", u32).field("WideAdapter", ushort()).field("CropMode", ushort()).field("NDFilter", ushort()).field("AutoBracketing", ushort()).field("MacroMode", ushort()).field("FlashMode", ushort()).field("FlashExposureComp", f64).field("ManualFlashOutput", f64);
}
function libraw_samsung_makernotes_t() {
  return new Struct2().field("ImageSizeFull", sizedArray(u32, 4)).field("ImageSizeCrop", sizedArray(u32, 4)).field("ColorSpace", sizedArray(i32, 2)).field("key", sizedArray(u32, 11)).field("DigitalGain", f64).field("DeviceType", i32).field("LensFirmware", sizedArray(u8, 32));
}
function libraw_sensor_highspeed_crop_t() {
  return new Struct2().field("cleft", ushort()).field("ctop", ushort()).field("cwidth", ushort()).field("cheight", ushort());
}
function libraw_shootinginfo_t() {
  return new Struct2().field("DriveMode", i16).field("FocusMode", i16).field("MeteringMode", i16).field("AFPoint", i16).field("ExposureMode", i16).field("ExposureProgram", i16).field("ImageStabilization", i16).field("BodySerial", sizedArray(u8, 64)).field("InternalBodySerial", sizedArray(u8, 64));
}
function libraw_sony_info_t() {
  return new Struct2().field("CameraType", ushort()).field("Sony0x9400_version", uchar()).field("Sony0x9400_ReleaseMode2", uchar()).field("Sony0x9400_SequenceImageNumber", u32).field("Sony0x9400_SequenceLength1", uchar()).field("Sony0x9400_SequenceFileNumber", u32).field("Sony0x9400_SequenceLength2", uchar()).field("AFAreaModeSetting", u8).field("AFAreaMode", u16).field("FlexibleSpotPosition", sizedArray(ushort(), 2)).field("AFPointSelected", u8).field("AFPointSelected_0x201e", u8).field("nAFPointsUsed", i16).field("AFPointsUsed", sizedArray(u8, 10)).field("AFTracking", u8).field("AFType", u8).field("FocusLocation", sizedArray(ushort(), 4)).field("FocusPosition", ushort()).field("AFMicroAdjValue", i8).field("AFMicroAdjOn", i8).field("AFMicroAdjRegisteredLenses", uchar()).field("VariableLowPassFilter", ushort()).field("LongExposureNoiseReduction", u32).field("HighISONoiseReduction", ushort()).field("HDR", sizedArray(ushort(), 2)).field("group2010", ushort()).field("group9050", ushort()).field("len_group9050", ushort()).field("real_iso_offset", ushort()).field("MeteringMode_offset", ushort()).field("ExposureProgram_offset", ushort()).field("ReleaseMode2_offset", ushort()).field("MinoltaCamID", u32).field("firmware", f32).field("ImageCount3_offset", ushort()).field("ImageCount3", u32).field("ElectronicFrontCurtainShutter", u32).field("MeteringMode2", ushort()).field("SonyDateTime", sizedArray(u8, 20)).field("ShotNumberSincePowerUp", u32).field("PixelShiftGroupPrefix", ushort()).field("PixelShiftGroupID", u32).field("nShotsInPixelShiftGroup", u8).field("numInPixelShiftGroup", u8).field("prd_ImageHeight", ushort()).field("prd_ImageWidth", ushort()).field("prd_Total_bps", ushort()).field("prd_Active_bps", ushort()).field("prd_StorageMethod", ushort()).field("prd_BayerPattern", ushort()).field("SonyRawFileType", ushort()).field("RAWFileType", ushort()).field("RawSizeType", ushort()).field("Quality", u32).field("FileFormat", ushort()).field("MetaVersion", sizedArray(u8, 16)).field("AspectRatio", f32);
}
function libraw_thumbnail_t() {
  return new Struct2().field("tformat", LibRaw_thumbnail_formats()).field("twidth", ushort()).field("theight", ushort()).field("tlength", u32).field("tcolors", i32).field("thumb", ptr(u8));
}
function time_t() {
  return i64;
}
function uchar() {
  return u8;
}
function ushort() {
  return u16;
}

// dist/index.js
import initializeLibRawWasm from "./libraw.mjs";
var imgother_t = libraw_imgother_t().override("desc", sizedCharArrayAsString(512)).override("artist", sizedCharArrayAsString(64));
var iparams_t = libraw_iparams_t().override("make", sizedCharArrayAsString(64)).override("model", sizedCharArrayAsString(64)).override("software", sizedCharArrayAsString(64)).override("normalized_make", sizedCharArrayAsString(64)).override("normalized_model", sizedCharArrayAsString(64)).override("cdesc", sizedCharArrayAsString(5)).override("xmpdata", charPointerAsString());
var makernotes_lens_t = libraw_makernotes_lens_t().override("Lens", sizedCharArrayAsString(128)).override("body", sizedCharArrayAsString(64)).override("FocalType", enumLike(i16, {
  unknown: 0,
  "fixed focal": 1,
  zoom: 2
})).override("LensFeatures_pre", sizedCharArrayAsString(16)).override("LensFeatures_suf", sizedCharArrayAsString(16)).override("Teleconverter", sizedCharArrayAsString(128)).override("Adapter", sizedCharArrayAsString(128)).override("Attachment", sizedCharArrayAsString(128));
var lensinfo_t = libraw_lensinfo_t().override("LensMake", sizedCharArrayAsString(128)).override("Lens", sizedCharArrayAsString(128)).override("LensSerial", sizedCharArrayAsString(128)).override("InternalLensSerial", sizedCharArrayAsString(128)).override("makernotes", makernotes_lens_t);
var processed_image_t = libraw_processed_image_t().override("data", {
  size: 1,
  read(opts, ctx) {
    const offset = opts.offset ?? 0;
    const size = ctx.data_size;
    return opts.buf.slice(offset, offset + size);
  }
});
var shootinginfo_t = libraw_shootinginfo_t().override("BodySerial", sizedCharArrayAsString(64)).override("InternalBodySerial", sizedCharArrayAsString(64));
var makernotes_t = libraw_makernotes_t();
var thumbnail_t = libraw_thumbnail_t().override("thumb", pointerArrayFromLengthField(u8, "tlength"));
var LibRawError = class extends Error {
  code;
  constructor(code, message) {
    super(message);
    this.code = code;
    this.name = "LibRawError";
  }
};
var LibRaw = class _LibRaw {
  static modulePromise;
  static module;
  lr = 0;
  inputPtr = 0;
  _status = "loading";
  get status() {
    return this._status;
  }
  constructor() {
    this.setup();
  }
  static async initialize(wasm) {
    if (_LibRaw.modulePromise === void 0) {
      const mod = initializeLibRawWasm({
        instantiateWasm: _LibRaw.createInstantiateWasm(wasm)
      });
      _LibRaw.modulePromise = mod;
      _LibRaw.module = await mod;
    }
    return await _LibRaw.modulePromise;
  }
  static createInstantiateWasm(wasm) {
    if (wasm === void 0)
      return void 0;
    return async (importObject, cb) => {
      const wasmResponse = await wasm;
      const instantiated = await (wasmResponse instanceof Response ? WebAssembly.instantiateStreaming(wasmResponse, importObject) : WebAssembly.instantiate(wasmResponse, importObject));
      cb(instantiated.instance, instantiated.module);
    };
  }
  async waitUntilReady() {
    await _LibRaw.modulePromise;
  }
  async setup() {
    await _LibRaw.initialize();
    this._status = "ready";
    this.lr ||= _LibRaw.module._libraw_init(0);
  }
  open(buffer) {
    if (buffer.byteLength === 0) {
      throw new RangeError("Cannot open an empty camera-raw buffer");
    }
    this.recycle();
    const dataPtr = _LibRaw.module._malloc(buffer.byteLength);
    if (!dataPtr) {
      throw new Error(`Unable to allocate ${buffer.byteLength} bytes for camera-raw input`);
    }
    try {
      const dataHeap = new Uint8Array(_LibRaw.module.HEAPU8.buffer, dataPtr, buffer.byteLength);
      dataHeap.set(new Uint8Array(buffer));
      this.handleError(_LibRaw.module._libraw_open_buffer(this.lr, dataPtr, buffer.byteLength));
      this.inputPtr = dataPtr;
    } catch (error) {
      _LibRaw.module._libraw_recycle(this.lr);
      _LibRaw.module._free(dataPtr);
      throw error;
    }
  }
  unpack() {
    this.handleError(_LibRaw.module._libraw_unpack(this.lr));
  }
  unpackThumb() {
    this.handleError(_LibRaw.module._libraw_unpack_thumb(this.lr));
  }
  unpackThumbEx(i) {
    this.handleError(_LibRaw.module._libraw_unpack_thumb_ex(this.lr, i));
  }
  raw2image() {
    this.handleError(_LibRaw.module._libraw_raw2image(this.lr));
  }
  dcrawProcess() {
    this.handleError(_LibRaw.module._libraw_dcraw_process(this.lr));
  }
  dcrawMakeMemImage() {
    const errcPtr = _LibRaw.module._malloc(4);
    const ptr2 = _LibRaw.module._libraw_dcraw_make_mem_image(this.lr, errcPtr);
    const code = this.readI32(errcPtr);
    _LibRaw.module._free(errcPtr);
    if (!ptr2) {
      this.handleError(code);
      throw new Error("LibRaw did not return a processed image");
    }
    const ret = this.readProcessedImage(ptr2);
    _LibRaw.module._libraw_dcraw_clear_mem(ptr2);
    return ret;
  }
  dcrawMakeMemThumb() {
    const errcPtr = _LibRaw.module._malloc(4);
    const ptr2 = _LibRaw.module._libraw_dcraw_make_mem_thumb(this.lr, errcPtr);
    const code = this.readI32(errcPtr);
    _LibRaw.module._free(errcPtr);
    this.handleError(code);
    if (!ptr2)
      throw new Error("Unexpected error");
    const ret = this.readProcessedImage(ptr2);
    _LibRaw.module._libraw_dcraw_clear_mem(ptr2);
    return ret;
  }
  readProcessedImage(processed) {
    return processed_image_t.read({
      buf: _LibRaw.module.HEAPU8,
      offset: processed
    });
  }
  readRawPixels(ptr2, channels) {
    if (!ptr2)
      return null;
    const height = this.getRawHeight();
    const rowLength = this.getRawWidth() * channels;
    const pitch = this.getRawPitch();
    const stride = pitch ? pitch / Uint16Array.BYTES_PER_ELEMENT : rowLength;
    if (!Number.isInteger(stride) || stride < rowLength) {
      throw new Error(`Raw pitch ${pitch} bytes cannot contain ${rowLength} 16-bit values`);
    }
    const source = new Uint16Array(_LibRaw.module.HEAPU8.buffer, ptr2, stride * height);
    if (stride === rowLength)
      return source.slice();
    const pixels = new Uint16Array(rowLength * height);
    for (let row = 0; row < height; row++) {
      const start = row * stride;
      pixels.set(source.subarray(start, start + rowLength), row * rowLength);
    }
    return pixels;
  }
  getActiveHeight() {
    return _LibRaw.module._libraw_get_active_height(this.lr);
  }
  getActiveWidth() {
    return _LibRaw.module._libraw_get_active_width(this.lr);
  }
  getBlackLevel(index) {
    return _LibRaw.module._libraw_get_black_level(this.lr, index);
  }
  getBottomMargin() {
    return _LibRaw.module._libraw_get_bottom_margin(this.lr);
  }
  getCdesc(index) {
    return _LibRaw.module._libraw_get_cdesc(this.lr, index);
  }
  getCmatrix(i, j) {
    return _LibRaw.module._libraw_get_cmatrix(this.lr, i, j);
  }
  getColors() {
    return _LibRaw.module._libraw_get_colors(this.lr);
  }
  getFilters() {
    return _LibRaw.module._libraw_get_filters(this.lr);
  }
  getFlip() {
    return _LibRaw.module._libraw_get_flip(this.lr);
  }
  getIsFoveon() {
    return Boolean(_LibRaw.module._libraw_get_is_foveon(this.lr));
  }
  getRawHeight() {
    return _LibRaw.module._libraw_get_raw_height(this.lr);
  }
  getRawWidth() {
    return _LibRaw.module._libraw_get_raw_width(this.lr);
  }
  getRawPitch() {
    return _LibRaw.module._libraw_get_raw_pitch(this.lr);
  }
  getIHeight() {
    return _LibRaw.module._libraw_get_iheight(this.lr);
  }
  getIWidth() {
    return _LibRaw.module._libraw_get_iwidth(this.lr);
  }
  getCamMul(index) {
    return _LibRaw.module._libraw_get_cam_mul(this.lr, index);
  }
  getPreMul(index) {
    return _LibRaw.module._libraw_get_pre_mul(this.lr, index);
  }
  getLeftMargin() {
    return _LibRaw.module._libraw_get_left_margin(this.lr);
  }
  getLinearMax(index) {
    return _LibRaw.module._libraw_get_linear_max(this.lr, index);
  }
  getPixelAspect() {
    return _LibRaw.module._libraw_get_pixel_aspect(this.lr);
  }
  getRightMargin() {
    return _LibRaw.module._libraw_get_right_margin(this.lr);
  }
  getTopMargin() {
    return _LibRaw.module._libraw_get_top_margin(this.lr);
  }
  getRgbCam(index1, index2) {
    return _LibRaw.module._libraw_get_rgb_cam(this.lr, index1, index2);
  }
  getColorMaximum() {
    return _LibRaw.module._libraw_get_color_maximum(this.lr);
  }
  getBlack() {
    return _LibRaw.module._libraw_get_black(this.lr);
  }
  getCblack(index) {
    return _LibRaw.module._libraw_get_cblack(this.lr, index);
  }
  getDataMaximum() {
    return _LibRaw.module._libraw_get_data_maximum(this.lr);
  }
  getCamXyz(i, j) {
    return _LibRaw.module._libraw_get_cam_xyz(this.lr, i, j);
  }
  setUserMul(index, val) {
    _LibRaw.module._libraw_set_user_mul(this.lr, index, val);
  }
  setDemosaic(value) {
    _LibRaw.module._libraw_set_demosaic(this.lr, value);
  }
  setAdjustMaximumThr(value) {
    _LibRaw.module._libraw_set_adjust_maximum_thr(this.lr, value);
  }
  setOutputColor(value) {
    _LibRaw.module._libraw_set_output_color(this.lr, value);
  }
  setHalfSize(value) {
    _LibRaw.module._libraw_set_half_size(this.lr, value);
  }
  setUseCameraWb(value) {
    _LibRaw.module._libraw_set_use_camera_wb(this.lr, value);
  }
  setOutputBps(value) {
    _LibRaw.module._libraw_set_output_bps(this.lr, value);
  }
  setGamma(index, value) {
    _LibRaw.module._libraw_set_gamma(this.lr, index, value);
  }
  setNoAutoBright(value) {
    _LibRaw.module._libraw_set_no_auto_bright(this.lr, value);
  }
  setBright(value) {
    _LibRaw.module._libraw_set_bright(this.lr, value);
  }
  setHighlight(value) {
    _LibRaw.module._libraw_set_highlight(this.lr, value);
  }
  setFbddNoiserd(value) {
    _LibRaw.module._libraw_set_fbdd_noiserd(this.lr, value);
  }
  static version() {
    if (_LibRaw.module === void 0)
      throw new Error("Not initialized");
    const ptr2 = _LibRaw.module._libraw_version();
    return sizedCharArrayAsString(Number.POSITIVE_INFINITY).read({ buf: _LibRaw.module.HEAPU8, offset: ptr2 }, {});
  }
  static versionNumber() {
    if (_LibRaw.module === void 0)
      throw new Error("Not initialized");
    return _LibRaw.module._libraw_versionNumber();
  }
  static cameraCount() {
    if (_LibRaw.module === void 0)
      throw new Error("Not initialized");
    return _LibRaw.module._libraw_cameraCount();
  }
  static cameraList() {
    if (_LibRaw.module === void 0)
      throw new Error("Not initialized");
    const ptr2 = _LibRaw.module._libraw_cameraList();
    const length = _LibRaw.cameraCount();
    return sizedArray(charPointerAsString(), length).read({ buf: _LibRaw.module.HEAPU8, offset: ptr2 }, {});
  }
  unpackFunctionName() {
    return this.readString(_LibRaw.module._libraw_unpack_function_name(this.lr));
  }
  color(row, col) {
    return _LibRaw.module._libraw_COLOR(this.lr, row, col);
  }
  getColor3Image() {
    const ptr2 = _LibRaw.module._libraw_get_color3_image(this.lr);
    return this.readRawPixels(ptr2, 3);
  }
  getColor4Image() {
    const ptr2 = _LibRaw.module._libraw_get_color4_image(this.lr);
    return this.readRawPixels(ptr2, 4);
  }
  recycle() {
    _LibRaw.module._libraw_recycle(this.lr);
    this.releaseInput();
  }
  getRawImage() {
    const ptr2 = _LibRaw.module._libraw_get_raw_image(this.lr);
    return this.readRawPixels(ptr2, 1);
  }
  getIParams() {
    return iparams_t.read({
      buf: _LibRaw.module.HEAPU8,
      offset: _LibRaw.module._libraw_get_iparams(this.lr)
    });
  }
  getLensInfo() {
    return lensinfo_t.read({
      buf: _LibRaw.module.HEAPU8,
      offset: _LibRaw.module._libraw_get_lensinfo(this.lr)
    });
  }
  getImgOther() {
    return imgother_t.read({
      buf: _LibRaw.module.HEAPU8,
      offset: _LibRaw.module._libraw_get_imgother(this.lr)
    });
  }
  // getDecoderInfo() {
  // 	/**
  // 	 * @see https://github.com/LibRaw/LibRaw/blob/cccb97647fcee56801fa68231fa8a38aa8b52ef7/libraw/libraw_types.h#L120-L124
  // 	 * ```c
  // 	 * typedef struct {
  // 	 *   const char *decoder_name;
  // 	 *   unsigned decoder_flags;
  // 	 * } libraw_decoder_info_t;
  // 	 * ```
  // 	 */
  // 	const decoderInfoPtr = LibRaw.libraw._malloc(8) as LibRawDecoderInfo;
  // 	const code = LibRaw.libraw._libraw_get_decoder_info(decoderInfoPtr);
  // 	console.log({ code });
  // 	if (code) throw this.error(code);
  // 	const ptr = { ptr: decoderInfoPtr };
  // 	return {
  // 		decoderName: this.readString(this.readU32(ptr) as CharPtr),
  // 		decoderFlags: this.readU32(ptr),
  // 	};
  // }
  getThumbnail() {
    return thumbnail_t.read({
      buf: _LibRaw.module.HEAPU8,
      offset: _LibRaw.module._libraw_get_thumbnail(this.lr)
    });
  }
  getShootingInfo() {
    return shootinginfo_t.read({
      buf: _LibRaw.module.HEAPU8,
      offset: _LibRaw.module._libraw_get_shootinginfo(this.lr)
    });
  }
  getMakernotes() {
    return makernotes_t.read({
      buf: _LibRaw.module.HEAPU8,
      offset: _LibRaw.module._libraw_get_makernotes(this.lr)
    });
  }
  handleError(code) {
    if (code) {
      const message = this.readString(_LibRaw.module._libraw_strerror(code));
      throw new LibRawError(code, message);
    }
  }
  readString(ptr2) {
    if (!ptr2)
      return "";
    return sizedCharArrayAsString(Number.POSITIVE_INFINITY).read({ buf: _LibRaw.module.HEAPU8, offset: ptr2 }, {});
  }
  readI32(ptr2) {
    return readI32({ buf: _LibRaw.module.HEAPU8, offset: ptr2 });
  }
  releaseInput() {
    if (!this.inputPtr)
      return;
    _LibRaw.module._free(this.inputPtr);
    this.inputPtr = 0;
  }
  dispose() {
    if (this._status === "disposed")
      return;
    _LibRaw.module._libraw_close(this.lr);
    this.lr = 0;
    this.releaseInput();
    this._status = "disposed";
  }
  [Symbol.dispose]() {
    this.dispose();
  }
};
export {
  LibRaw,
  LibRawError
};
