//---------------------------------------------------------------------
//
// QR Code Generator for JavaScript
//
// Copyright (c) 2009 Kazuhiko Arase
//
// URL: http://www.d-project.com/
//
// Licensed under the MIT license:
//  http://www.opensource.org/licenses/mit-license.php
//
// The word 'QR Code' is registered trademark of
// DENSO WAVE INCORPORATED
//  http://www.denso-wave.com/qrcode/faqpatent-e.html
//
//---------------------------------------------------------------------

var qrcode = function() {

  //---------------------------------------------------------------------
  // qrcode
  //---------------------------------------------------------------------

  /**
   * qrcode
   * @param typeNumber 1 to 40
   * @param errorCorrectionLevel 'L','M','Q','H'
   */
  var qrcode = function(typeNumber, errorCorrectionLevel) {

    var PAD0 = 0xEC;
    var PAD1 = 0x11;

    var _typeNumber = typeNumber;
    var _errorCorrectionLevel = QRErrorCorrectionLevel[errorCorrectionLevel];
    var _modules = null;
    var _moduleCount = 0;
    var _dataCache = null;
    var _dataList = [];

    var _this = {};

    var makeImpl = function(test, maskPattern) {

      _moduleCount = _typeNumber * 4 + 17;
      _modules = function(moduleCount) {
        var modules = new Array(moduleCount);
        for (var row = 0; row < moduleCount; row += 1) {
          modules[row] = new Array(moduleCount);
          for (var col = 0; col < moduleCount; col += 1) {
            modules[row][col] = null;
          }
        }
        return modules;
      }(_moduleCount);

      setupPositionProbePattern(0, 0);
      setupPositionProbePattern(_moduleCount - 7, 0);
      setupPositionProbePattern(0, _moduleCount - 7);
      setupPositionAdjustPattern();
      setupTimingPattern();
      setupTypeInfo(test, maskPattern);

      if (_typeNumber >= 7) {
        setupTypeNumber(test);
      }

      if (_dataCache == null) {
        _dataCache = createData(_typeNumber, _errorCorrectionLevel, _dataList);
      }

      mapData(_dataCache, maskPattern);
    };

    var setupPositionProbePattern = function(row, col) {

      for (var r = -1; r <= 7; r += 1) {

        if (row + r <= -1 || _moduleCount <= row + r) continue;

        for (var c = -1; c <= 7; c += 1) {

          if (col + c <= -1 || _moduleCount <= col + c) continue;

          if ( (0 <= r && r <= 6 && (c == 0 || c == 6) )
              || (0 <= c && c <= 6 && (r == 0 || r == 6) )
              || (2 <= r && r <= 4 && 2 <= c && c <= 4) ) {
            _modules[row + r][col + c] = true;
          } else {
            _modules[row + r][col + c] = false;
          }
        }
      }
    };

    var getBestMaskPattern = function() {

      var minLostPoint = 0;
      var pattern = 0;

      for (var i = 0; i < 8; i += 1) {

        makeImpl(true, i);

        var lostPoint = QRUtil.getLostPoint(_this);

        if (i == 0 || minLostPoint > lostPoint) {
          minLostPoint = lostPoint;
          pattern = i;
        }
      }

      return pattern;
    };

    var setupTimingPattern = function() {

      for (var r = 8; r < _moduleCount - 8; r += 1) {
        if (_modules[r][6] != null) {
          continue;
        }
        _modules[r][6] = (r % 2 == 0);
      }

      for (var c = 8; c < _moduleCount - 8; c += 1) {
        if (_modules[6][c] != null) {
          continue;
        }
        _modules[6][c] = (c % 2 == 0);
      }
    };

    var setupPositionAdjustPattern = function() {

      var pos = QRUtil.getPatternPosition(_typeNumber);

      for (var i = 0; i < pos.length; i += 1) {

        for (var j = 0; j < pos.length; j += 1) {

          var row = pos[i];
          var col = pos[j];

          if (_modules[row][col] != null) {
            continue;
          }

          for (var r = -2; r <= 2; r += 1) {

            for (var c = -2; c <= 2; c += 1) {

              if (r == -2 || r == 2 || c == -2 || c == 2
                  || (r == 0 && c == 0) ) {
                _modules[row + r][col + c] = true;
              } else {
                _modules[row + r][col + c] = false;
              }
            }
          }
        }
      }
    };

    var setupTypeNumber = function(test) {

      var bits = QRUtil.getBCHTypeNumber(_typeNumber);

      for (var i = 0; i < 18; i += 1) {
        var mod = (!test && ( (bits >> i) & 1) == 1);
        _modules[Math.floor(i / 3)][i % 3 + _moduleCount - 8 - 3] = mod;
      }

      for (var i = 0; i < 18; i += 1) {
        var mod = (!test && ( (bits >> i) & 1) == 1);
        _modules[i % 3 + _moduleCount - 8 - 3][Math.floor(i / 3)] = mod;
      }
    };

    var setupTypeInfo = function(test, maskPattern) {

      var data = (_errorCorrectionLevel << 3) | maskPattern;
      var bits = QRUtil.getBCHTypeInfo(data);

      // vertical
      for (var i = 0; i < 15; i += 1) {

        var mod = (!test && ( (bits >> i) & 1) == 1);

        if (i < 6) {
          _modules[i][8] = mod;
        } else if (i < 8) {
          _modules[i + 1][8] = mod;
        } else {
          _modules[_moduleCount - 15 + i][8] = mod;
        }
      }

      // horizontal
      for (var i = 0; i < 15; i += 1) {

        var mod = (!test && ( (bits >> i) & 1) == 1);

        if (i < 8) {
          _modules[8][_moduleCount - i - 1] = mod;
        } else if (i < 9) {
          _modules[8][15 - i - 1 + 1] = mod;
        } else {
          _modules[8][15 - i - 1] = mod;
        }
      }

      // fixed module
      _modules[_moduleCount - 8][8] = (!test);
    };

    var mapData = function(data, maskPattern) {

      var inc = -1;
      var row = _moduleCount - 1;
      var bitIndex = 7;
      var byteIndex = 0;
      var maskFunc = QRUtil.getMaskFunction(maskPattern);

      for (var col = _moduleCount - 1; col > 0; col -= 2) {

        if (col == 6) col -= 1;

        while (true) {

          for (var c = 0; c < 2; c += 1) {

            if (_modules[row][col - c] == null) {

              var dark = false;

              if (byteIndex < data.length) {
                dark = ( ( (data[byteIndex] >>> bitIndex) & 1) == 1);
              }

              var mask = maskFunc(row, col - c);

              if (mask) {
                dark = !dark;
              }

              _modules[row][col - c] = dark;
              bitIndex -= 1;

              if (bitIndex == -1) {
                byteIndex += 1;
                bitIndex = 7;
              }
            }
          }

          row += inc;

          if (row < 0 || _moduleCount <= row) {
            row -= inc;
            inc = -inc;
            break;
          }
        }
      }
    };

    var createBytes = function(buffer, rsBlocks) {

      var offset = 0;

      var maxDcCount = 0;
      var maxEcCount = 0;

      var dcdata = new Array(rsBlocks.length);
      var ecdata = new Array(rsBlocks.length);

      for (var r = 0; r < rsBlocks.length; r += 1) {

        var dcCount = rsBlocks[r].dataCount;
        var ecCount = rsBlocks[r].totalCount - dcCount;

        maxDcCount = Math.max(maxDcCount, dcCount);
        maxEcCount = Math.max(maxEcCount, ecCount);

        dcdata[r] = new Array(dcCount);

        for (var i = 0; i < dcdata[r].length; i += 1) {
          dcdata[r][i] = 0xff & buffer.getBuffer()[i + offset];
        }
        offset += dcCount;

        var rsPoly = QRUtil.getErrorCorrectPolynomial(ecCount);
        var rawPoly = qrPolynomial(dcdata[r], rsPoly.getLength() - 1);

        var modPoly = rawPoly.mod(rsPoly);
        ecdata[r] = new Array(rsPoly.getLength() - 1);
        for (var i = 0; i < ecdata[r].length; i += 1) {
          var modIndex = i + modPoly.getLength() - ecdata[r].length;
          ecdata[r][i] = (modIndex >= 0)? modPoly.getAt(modIndex) : 0;
        }
      }

      var totalCodeCount = 0;
      for (var i = 0; i < rsBlocks.length; i += 1) {
        totalCodeCount += rsBlocks[i].totalCount;
      }

      var data = new Array(totalCodeCount);
      var index = 0;

      for (var i = 0; i < maxDcCount; i += 1) {
        for (var r = 0; r < rsBlocks.length; r += 1) {
          if (i < dcdata[r].length) {
            data[index] = dcdata[r][i];
            index += 1;
          }
        }
      }

      for (var i = 0; i < maxEcCount; i += 1) {
        for (var r = 0; r < rsBlocks.length; r += 1) {
          if (i < ecdata[r].length) {
            data[index] = ecdata[r][i];
            index += 1;
          }
        }
      }

      return data;
    };

    var createData = function(typeNumber, errorCorrectionLevel, dataList) {

      var rsBlocks = QRRSBlock.getRSBlocks(typeNumber, errorCorrectionLevel);

      var buffer = qrBitBuffer();

      for (var i = 0; i < dataList.length; i += 1) {
        var data = dataList[i];
        buffer.put(data.getMode(), 4);
        buffer.put(data.getLength(), QRUtil.getLengthInBits(data.getMode(), typeNumber) );
        data.write(buffer);
      }

      // calc num max data.
      var totalDataCount = 0;
      for (var i = 0; i < rsBlocks.length; i += 1) {
        totalDataCount += rsBlocks[i].dataCount;
      }

      if (buffer.getLengthInBits() > totalDataCount * 8) {
        throw 'code length overflow. ('
          + buffer.getLengthInBits()
          + '>'
          + totalDataCount * 8
          + ')';
      }

      // end code
      if (buffer.getLengthInBits() + 4 <= totalDataCount * 8) {
        buffer.put(0, 4);
      }

      // padding
      while (buffer.getLengthInBits() % 8 != 0) {
        buffer.putBit(false);
      }

      // padding
      while (true) {

        if (buffer.getLengthInBits() >= totalDataCount * 8) {
          break;
        }
        buffer.put(PAD0, 8);

        if (buffer.getLengthInBits() >= totalDataCount * 8) {
          break;
        }
        buffer.put(PAD1, 8);
      }

      return createBytes(buffer, rsBlocks);
    };

    _this.addData = function(data, mode) {

      mode = mode || 'Byte';

      var newData = null;

      switch(mode) {
      case 'Numeric' :
        newData = qrNumber(data);
        break;
      case 'Alphanumeric' :
        newData = qrAlphaNum(data);
        break;
      case 'Byte' :
        newData = qr8BitByte(data);
        break;
      case 'Kanji' :
        newData = qrKanji(data);
        break;
      default :
        throw 'mode:' + mode;
      }

      _dataList.push(newData);
      _dataCache = null;
    };

    _this.isDark = function(row, col) {
      if (row < 0 || _moduleCount <= row || col < 0 || _moduleCount <= col) {
        throw row + ',' + col;
      }
      return _modules[row][col];
    };

    _this.getModuleCount = function() {
      return _moduleCount;
    };

    _this.make = function() {
      if (_typeNumber < 1) {
        var typeNumber = 1;

        for (; typeNumber < 40; typeNumber++) {
          var rsBlocks = QRRSBlock.getRSBlocks(typeNumber, _errorCorrectionLevel);
          var buffer = qrBitBuffer();

          for (var i = 0; i < _dataList.length; i++) {
            var data = _dataList[i];
            buffer.put(data.getMode(), 4);
            buffer.put(data.getLength(), QRUtil.getLengthInBits(data.getMode(), typeNumber) );
            data.write(buffer);
          }

          var totalDataCount = 0;
          for (var i = 0; i < rsBlocks.length; i++) {
            totalDataCount += rsBlocks[i].dataCount;
          }

          if (buffer.getLengthInBits() <= totalDataCount * 8) {
            break;
          }
        }

        _typeNumber = typeNumber;
      }

      makeImpl(false, getBestMaskPattern() );
    };

    _this.createTableTag = function(cellSize, margin) {

      cellSize = cellSize || 2;
      margin = (typeof margin == 'undefined')? cellSize * 4 : margin;

      var qrHtml = '';

      qrHtml += '<table style="';
      qrHtml += ' border-width: 0px; border-style: none;';
      qrHtml += ' border-collapse: collapse;';
      qrHtml += ' padding: 0px; margin: ' + margin + 'px;';
      qrHtml += '">';
      qrHtml += '<tbody>';

      for (var r = 0; r < _this.getModuleCount(); r += 1) {

        qrHtml += '<tr>';

        for (var c = 0; c < _this.getModuleCount(); c += 1) {
          qrHtml += '<td style="';
          qrHtml += ' border-width: 0px; border-style: none;';
          qrHtml += ' border-collapse: collapse;';
          qrHtml += ' padding: 0px; margin: 0px;';
          qrHtml += ' width: ' + cellSize + 'px;';
          qrHtml += ' height: ' + cellSize + 'px;';
          qrHtml += ' background-color: ';
          qrHtml += _this.isDark(r, c)? '#000000' : '#ffffff';
          qrHtml += ';';
          qrHtml += '"/>';
        }

        qrHtml += '</tr>';
      }

      qrHtml += '</tbody>';
      qrHtml += '</table>';

      return qrHtml;
    };

    _this.createSvgTag = function(cellSize, margin, alt, title) {

      var opts = {};
      if (typeof arguments[0] == 'object') {
        // Called by options.
        opts = arguments[0];
        // overwrite cellSize and margin.
        cellSize = opts.cellSize;
        margin = opts.margin;
        alt = opts.alt;
        title = opts.title;
      }

      cellSize = cellSize || 2;
      margin = (typeof margin == 'undefined')? cellSize * 4 : margin;

      // Compose alt property surrogate
      alt = (typeof alt === 'string') ? {text: alt} : alt || {};
      alt.text = alt.text || null;
      alt.id = (alt.text) ? alt.id || 'qrcode-description' : null;

      // Compose title property surrogate
      title = (typeof title === 'string') ? {text: title} : title || {};
      title.text = title.text || null;
      title.id = (title.text) ? title.id || 'qrcode-title' : null;

      var size = _this.getModuleCount() * cellSize + margin * 2;
      var c, mc, r, mr, qrSvg='', rect;

      rect = 'l' + cellSize + ',0 0,' + cellSize +
        ' -' + cellSize + ',0 0,-' + cellSize + 'z ';

      qrSvg += '<svg version="1.1" xmlns="http://www.w3.org/2000/svg"';
      qrSvg += !opts.scalable ? ' width="' + size + 'px" height="' + size + 'px"' : '';
      qrSvg += ' viewBox="0 0 ' + size + ' ' + size + '" ';
      qrSvg += ' preserveAspectRatio="xMinYMin meet"';
      qrSvg += (title.text || alt.text) ? ' role="img" aria-labelledby="' +
          escapeXml([title.id, alt.id].join(' ').trim() ) + '"' : '';
      qrSvg += '>';
      qrSvg += (title.text) ? '<title id="' + escapeXml(title.id) + '">' +
          escapeXml(title.text) + '</title>' : '';
      qrSvg += (alt.text) ? '<description id="' + escapeXml(alt.id) + '">' +
          escapeXml(alt.text) + '</description>' : '';
      qrSvg += '<rect width="100%" height="100%" fill="white" cx="0" cy="0"/>';
      qrSvg += '<path d="';

      for (r = 0; r < _this.getModuleCount(); r += 1) {
        mr = r * cellSize + margin;
        for (c = 0; c < _this.getModuleCount(); c += 1) {
          if (_this.isDark(r, c) ) {
            mc = c*cellSize+margin;
            qrSvg += 'M' + mc + ',' + mr + rect;
          }
        }
      }

      qrSvg += '" stroke="transparent" fill="black"/>';
      qrSvg += '</svg>';

      return qrSvg;
    };

    _this.createDataURL = function(cellSize, margin) {

      cellSize = cellSize || 2;
      margin = (typeof margin == 'undefined')? cellSize * 4 : margin;

      var size = _this.getModuleCount() * cellSize + margin * 2;
      var min = margin;
      var max = size - margin;

      return createDataURL(size, size, function(x, y) {
        if (min <= x && x < max && min <= y && y < max) {
          var c = Math.floor( (x - min) / cellSize);
          var r = Math.floor( (y - min) / cellSize);
          return _this.isDark(r, c)? 0 : 1;
        } else {
          return 1;
        }
      } );
    };

    _this.createImgTag = function(cellSize, margin, alt) {

      cellSize = cellSize || 2;
      margin = (typeof margin == 'undefined')? cellSize * 4 : margin;

      var size = _this.getModuleCount() * cellSize + margin * 2;

      var img = '';
      img += '<img';
      img += '\u0020src="';
      img += _this.createDataURL(cellSize, margin);
      img += '"';
      img += '\u0020width="';
      img += size;
      img += '"';
      img += '\u0020height="';
      img += size;
      img += '"';
      if (alt) {
        img += '\u0020alt="';
        img += escapeXml(alt);
        img += '"';
      }
      img += '/>';

      return img;
    };

    var escapeXml = function(s) {
      var escaped = '';
      for (var i = 0; i < s.length; i += 1) {
        var c = s.charAt(i);
        switch(c) {
        case '<': escaped += '&lt;'; break;
        case '>': escaped += '&gt;'; break;
        case '&': escaped += '&amp;'; break;
        case '"': escaped += '&quot;'; break;
        default : escaped += c; break;
        }
      }
      return escaped;
    };

    var _createHalfASCII = function(margin) {
      var cellSize = 1;
      margin = (typeof margin == 'undefined')? cellSize * 2 : margin;

      var size = _this.getModuleCount() * cellSize + margin * 2;
      var min = margin;
      var max = size - margin;

      var y, x, r1, r2, p;

      var blocks = {
        '██': '█',
        '█ ': '▀',
        ' █': '▄',
        '  ': ' '
      };

      var blocksLastLineNoMargin = {
        '██': '▀',
        '█ ': '▀',
        ' █': ' ',
        '  ': ' '
      };

      var ascii = '';
      for (y = 0; y < size; y += 2) {
        r1 = Math.floor((y - min) / cellSize);
        r2 = Math.floor((y + 1 - min) / cellSize);
        for (x = 0; x < size; x += 1) {
          p = '█';

          if (min <= x && x < max && min <= y && y < max && _this.isDark(r1, Math.floor((x - min) / cellSize))) {
            p = ' ';
          }

          if (min <= x && x < max && min <= y+1 && y+1 < max && _this.isDark(r2, Math.floor((x - min) / cellSize))) {
            p += ' ';
          }
          else {
            p += '█';
          }

          // Output 2 characters per pixel, to create full square. 1 character per pixels gives only half width of square.
          ascii += (margin < 1 && y+1 >= max) ? blocksLastLineNoMargin[p] : blocks[p];
        }

        ascii += '\n';
      }

      if (size % 2 && margin > 0) {
        return ascii.substring(0, ascii.length - size - 1) + Array(size+1).join('▀');
      }

      return ascii.substring(0, ascii.length-1);
    };

    _this.createASCII = function(cellSize, margin) {
      cellSize = cellSize || 1;

      if (cellSize < 2) {
        return _createHalfASCII(margin);
      }

      cellSize -= 1;
      margin = (typeof margin == 'undefined')? cellSize * 2 : margin;

      var size = _this.getModuleCount() * cellSize + margin * 2;
      var min = margin;
      var max = size - margin;

      var y, x, r, p;

      var white = Array(cellSize+1).join('██');
      var black = Array(cellSize+1).join('  ');

      var ascii = '';
      var line = '';
      for (y = 0; y < size; y += 1) {
        r = Math.floor( (y - min) / cellSize);
        line = '';
        for (x = 0; x < size; x += 1) {
          p = 1;

          if (min <= x && x < max && min <= y && y < max && _this.isDark(r, Math.floor((x - min) / cellSize))) {
            p = 0;
          }

          // Output 2 characters per pixel, to create full square. 1 character per pixels gives only half width of square.
          line += p ? white : black;
        }

        for (r = 0; r < cellSize; r += 1) {
          ascii += line + '\n';
        }
      }

      return ascii.substring(0, ascii.length-1);
    };

    _this.renderTo2dContext = function(context, cellSize) {
      cellSize = cellSize || 2;
      var length = _this.getModuleCount();
      for (var row = 0; row < length; row++) {
        for (var col = 0; col < length; col++) {
          context.fillStyle = _this.isDark(row, col) ? 'black' : 'white';
          context.fillRect(row * cellSize, col * cellSize, cellSize, cellSize);
        }
      }
    }

    return _this;
  };

  //---------------------------------------------------------------------
  // qrcode.stringToBytes
  //---------------------------------------------------------------------

  qrcode.stringToBytesFuncs = {
    'default' : function(s) {
      var bytes = [];
      for (var i = 0; i < s.length; i += 1) {
        var c = s.charCodeAt(i);
        bytes.push(c & 0xff);
      }
      return bytes;
    }
  };

  qrcode.stringToBytes = qrcode.stringToBytesFuncs['default'];

  //---------------------------------------------------------------------
  // qrcode.createStringToBytes
  //---------------------------------------------------------------------

  /**
   * @param unicodeData base64 string of byte array.
   * [16bit Unicode],[16bit Bytes], ...
   * @param numChars
   */
  qrcode.createStringToBytes = function(unicodeData, numChars) {

    // create conversion map.

    var unicodeMap = function() {

      var bin = base64DecodeInputStream(unicodeData);
      var read = function() {
        var b = bin.read();
        if (b == -1) throw 'eof';
        return b;
      };

      var count = 0;
      var unicodeMap = {};
      while (true) {
        var b0 = bin.read();
        if (b0 == -1) break;
        var b1 = read();
        var b2 = read();
        var b3 = read();
        var k = String.fromCharCode( (b0 << 8) | b1);
        var v = (b2 << 8) | b3;
        unicodeMap[k] = v;
        count += 1;
      }
      if (count != numChars) {
        throw count + ' != ' + numChars;
      }

      return unicodeMap;
    }();

    var unknownChar = '?'.charCodeAt(0);

    return function(s) {
      var bytes = [];
      for (var i = 0; i < s.length; i += 1) {
        var c = s.charCodeAt(i);
        if (c < 128) {
          bytes.push(c);
        } else {
          var b = unicodeMap[s.charAt(i)];
          if (typeof b == 'number') {
            if ( (b & 0xff) == b) {
              // 1byte
              bytes.push(b);
            } else {
              // 2bytes
              bytes.push(b >>> 8);
              bytes.push(b & 0xff);
            }
          } else {
            bytes.push(unknownChar);
          }
        }
      }
      return bytes;
    };
  };

  //---------------------------------------------------------------------
  // QRMode
  //---------------------------------------------------------------------

  var QRMode = {
    MODE_NUMBER :    1 << 0,
    MODE_ALPHA_NUM : 1 << 1,
    MODE_8BIT_BYTE : 1 << 2,
    MODE_KANJI :     1 << 3
  };

  //---------------------------------------------------------------------
  // QRErrorCorrectionLevel
  //---------------------------------------------------------------------

  var QRErrorCorrectionLevel = {
    L : 1,
    M : 0,
    Q : 3,
    H : 2
  };

  //---------------------------------------------------------------------
  // QRMaskPattern
  //---------------------------------------------------------------------

  var QRMaskPattern = {
    PATTERN000 : 0,
    PATTERN001 : 1,
    PATTERN010 : 2,
    PATTERN011 : 3,
    PATTERN100 : 4,
    PATTERN101 : 5,
    PATTERN110 : 6,
    PATTERN111 : 7
  };

  //---------------------------------------------------------------------
  // QRUtil
  //---------------------------------------------------------------------

  var QRUtil = function() {

    var PATTERN_POSITION_TABLE = [
      [],
      [6, 18],
      [6, 22],
      [6, 26],
      [6, 30],
      [6, 34],
      [6, 22, 38],
      [6, 24, 42],
      [6, 26, 46],
      [6, 28, 50],
      [6, 30, 54],
      [6, 32, 58],
      [6, 34, 62],
      [6, 26, 46, 66],
      [6, 26, 48, 70],
      [6, 26, 50, 74],
      [6, 30, 54, 78],
      [6, 30, 56, 82],
      [6, 30, 58, 86],
      [6, 34, 62, 90],
      [6, 28, 50, 72, 94],
      [6, 26, 50, 74, 98],
      [6, 30, 54, 78, 102],
      [6, 28, 54, 80, 106],
      [6, 32, 58, 84, 110],
      [6, 30, 58, 86, 114],
      [6, 34, 62, 90, 118],
      [6, 26, 50, 74, 98, 122],
      [6, 30, 54, 78, 102, 126],
      [6, 26, 52, 78, 104, 130],
      [6, 30, 56, 82, 108, 134],
      [6, 34, 60, 86, 112, 138],
      [6, 30, 58, 86, 114, 142],
      [6, 34, 62, 90, 118, 146],
      [6, 30, 54, 78, 102, 126, 150],
      [6, 24, 50, 76, 102, 128, 154],
      [6, 28, 54, 80, 106, 132, 158],
      [6, 32, 58, 84, 110, 136, 162],
      [6, 26, 54, 82, 110, 138, 166],
      [6, 30, 58, 86, 114, 142, 170]
    ];
    var G15 = (1 << 10) | (1 << 8) | (1 << 5) | (1 << 4) | (1 << 2) | (1 << 1) | (1 << 0);
    var G18 = (1 << 12) | (1 << 11) | (1 << 10) | (1 << 9) | (1 << 8) | (1 << 5) | (1 << 2) | (1 << 0);
    var G15_MASK = (1 << 14) | (1 << 12) | (1 << 10) | (1 << 4) | (1 << 1);

    var _this = {};

    var getBCHDigit = function(data) {
      var digit = 0;
      while (data != 0) {
        digit += 1;
        data >>>= 1;
      }
      return digit;
    };

    _this.getBCHTypeInfo = function(data) {
      var d = data << 10;
      while (getBCHDigit(d) - getBCHDigit(G15) >= 0) {
        d ^= (G15 << (getBCHDigit(d) - getBCHDigit(G15) ) );
      }
      return ( (data << 10) | d) ^ G15_MASK;
    };

    _this.getBCHTypeNumber = function(data) {
      var d = data << 12;
      while (getBCHDigit(d) - getBCHDigit(G18) >= 0) {
        d ^= (G18 << (getBCHDigit(d) - getBCHDigit(G18) ) );
      }
      return (data << 12) | d;
    };

    _this.getPatternPosition = function(typeNumber) {
      return PATTERN_POSITION_TABLE[typeNumber - 1];
    };

    _this.getMaskFunction = function(maskPattern) {

      switch (maskPattern) {

      case QRMaskPattern.PATTERN000 :
        return function(i, j) { return (i + j) % 2 == 0; };
      case QRMaskPattern.PATTERN001 :
        return function(i, j) { return i % 2 == 0; };
      case QRMaskPattern.PATTERN010 :
        return function(i, j) { return j % 3 == 0; };
      case QRMaskPattern.PATTERN011 :
        return function(i, j) { return (i + j) % 3 == 0; };
      case QRMaskPattern.PATTERN100 :
        return function(i, j) { return (Math.floor(i / 2) + Math.floor(j / 3) ) % 2 == 0; };
      case QRMaskPattern.PATTERN101 :
        return function(i, j) { return (i * j) % 2 + (i * j) % 3 == 0; };
      case QRMaskPattern.PATTERN110 :
        return function(i, j) { return ( (i * j) % 2 + (i * j) % 3) % 2 == 0; };
      case QRMaskPattern.PATTERN111 :
        return function(i, j) { return ( (i * j) % 3 + (i + j) % 2) % 2 == 0; };

      default :
        throw 'bad maskPattern:' + maskPattern;
      }
    };

    _this.getErrorCorrectPolynomial = function(errorCorrectLength) {
      var a = qrPolynomial([1], 0);
      for (var i = 0; i < errorCorrectLength; i += 1) {
        a = a.multiply(qrPolynomial([1, QRMath.gexp(i)], 0) );
      }
      return a;
    };

    _this.getLengthInBits = function(mode, type) {

      if (1 <= type && type < 10) {

        // 1 - 9

        switch(mode) {
        case QRMode.MODE_NUMBER    : return 10;
        case QRMode.MODE_ALPHA_NUM : return 9;
        case QRMode.MODE_8BIT_BYTE : return 8;
        case QRMode.MODE_KANJI     : return 8;
        default :
          throw 'mode:' + mode;
        }

      } else if (type < 27) {

        // 10 - 26

        switch(mode) {
        case QRMode.MODE_NUMBER    : return 12;
        case QRMode.MODE_ALPHA_NUM : return 11;
        case QRMode.MODE_8BIT_BYTE : return 16;
        case QRMode.MODE_KANJI     : return 10;
        default :
          throw 'mode:' + mode;
        }

      } else if (type < 41) {

        // 27 - 40

        switch(mode) {
        case QRMode.MODE_NUMBER    : return 14;
        case QRMode.MODE_ALPHA_NUM : return 13;
        case QRMode.MODE_8BIT_BYTE : return 16;
        case QRMode.MODE_KANJI     : return 12;
        default :
          throw 'mode:' + mode;
        }

      } else {
        throw 'type:' + type;
      }
    };

    _this.getLostPoint = function(qrcode) {

      var moduleCount = qrcode.getModuleCount();

      var lostPoint = 0;

      // LEVEL1

      for (var row = 0; row < moduleCount; row += 1) {
        for (var col = 0; col < moduleCount; col += 1) {

          var sameCount = 0;
          var dark = qrcode.isDark(row, col);

          for (var r = -1; r <= 1; r += 1) {

            if (row + r < 0 || moduleCount <= row + r) {
              continue;
            }

            for (var c = -1; c <= 1; c += 1) {

              if (col + c < 0 || moduleCount <= col + c) {
                continue;
              }

              if (r == 0 && c == 0) {
                continue;
              }

              if (dark == qrcode.isDark(row + r, col + c) ) {
                sameCount += 1;
              }
            }
          }

          if (sameCount > 5) {
            lostPoint += (3 + sameCount - 5);
          }
        }
      };

      // LEVEL2

      for (var row = 0; row < moduleCount - 1; row += 1) {
        for (var col = 0; col < moduleCount - 1; col += 1) {
          var count = 0;
          if (qrcode.isDark(row, col) ) count += 1;
          if (qrcode.isDark(row + 1, col) ) count += 1;
          if (qrcode.isDark(row, col + 1) ) count += 1;
          if (qrcode.isDark(row + 1, col + 1) ) count += 1;
          if (count == 0 || count == 4) {
            lostPoint += 3;
          }
        }
      }

      // LEVEL3

      for (var row = 0; row < moduleCount; row += 1) {
        for (var col = 0; col < moduleCount - 6; col += 1) {
          if (qrcode.isDark(row, col)
              && !qrcode.isDark(row, col + 1)
              &&  qrcode.isDark(row, col + 2)
              &&  qrcode.isDark(row, col + 3)
              &&  qrcode.isDark(row, col + 4)
              && !qrcode.isDark(row, col + 5)
              &&  qrcode.isDark(row, col + 6) ) {
            lostPoint += 40;
          }
        }
      }

      for (var col = 0; col < moduleCount; col += 1) {
        for (var row = 0; row < moduleCount - 6; row += 1) {
          if (qrcode.isDark(row, col)
              && !qrcode.isDark(row + 1, col)
              &&  qrcode.isDark(row + 2, col)
              &&  qrcode.isDark(row + 3, col)
              &&  qrcode.isDark(row + 4, col)
              && !qrcode.isDark(row + 5, col)
              &&  qrcode.isDark(row + 6, col) ) {
            lostPoint += 40;
          }
        }
      }

      // LEVEL4

      var darkCount = 0;

      for (var col = 0; col < moduleCount; col += 1) {
        for (var row = 0; row < moduleCount; row += 1) {
          if (qrcode.isDark(row, col) ) {
            darkCount += 1;
          }
        }
      }

      var ratio = Math.abs(100 * darkCount / moduleCount / moduleCount - 50) / 5;
      lostPoint += ratio * 10;

      return lostPoint;
    };

    return _this;
  }();

  //---------------------------------------------------------------------
  // QRMath
  //---------------------------------------------------------------------

  var QRMath = function() {

    var EXP_TABLE = new Array(256);
    var LOG_TABLE = new Array(256);

    // initialize tables
    for (var i = 0; i < 8; i += 1) {
      EXP_TABLE[i] = 1 << i;
    }
    for (var i = 8; i < 256; i += 1) {
      EXP_TABLE[i] = EXP_TABLE[i - 4]
        ^ EXP_TABLE[i - 5]
        ^ EXP_TABLE[i - 6]
        ^ EXP_TABLE[i - 8];
    }
    for (var i = 0; i < 255; i += 1) {
      LOG_TABLE[EXP_TABLE[i] ] = i;
    }

    var _this = {};

    _this.glog = function(n) {

      if (n < 1) {
        throw 'glog(' + n + ')';
      }

      return LOG_TABLE[n];
    };

    _this.gexp = function(n) {

      while (n < 0) {
        n += 255;
      }

      while (n >= 256) {
        n -= 255;
      }

      return EXP_TABLE[n];
    };

    return _this;
  }();

  //---------------------------------------------------------------------
  // qrPolynomial
  //---------------------------------------------------------------------

  function qrPolynomial(num, shift) {

    if (typeof num.length == 'undefined') {
      throw num.length + '/' + shift;
    }

    var _num = function() {
      var offset = 0;
      while (offset < num.length && num[offset] == 0) {
        offset += 1;
      }
      var _num = new Array(num.length - offset + shift);
      for (var i = 0; i < num.length - offset; i += 1) {
        _num[i] = num[i + offset];
      }
      return _num;
    }();

    var _this = {};

    _this.getAt = function(index) {
      return _num[index];
    };

    _this.getLength = function() {
      return _num.length;
    };

    _this.multiply = function(e) {

      var num = new Array(_this.getLength() + e.getLength() - 1);

      for (var i = 0; i < _this.getLength(); i += 1) {
        for (var j = 0; j < e.getLength(); j += 1) {
          num[i + j] ^= QRMath.gexp(QRMath.glog(_this.getAt(i) ) + QRMath.glog(e.getAt(j) ) );
        }
      }

      return qrPolynomial(num, 0);
    };

    _this.mod = function(e) {

      if (_this.getLength() - e.getLength() < 0) {
        return _this;
      }

      var ratio = QRMath.glog(_this.getAt(0) ) - QRMath.glog(e.getAt(0) );

      var num = new Array(_this.getLength() );
      for (var i = 0; i < _this.getLength(); i += 1) {
        num[i] = _this.getAt(i);
      }

      for (var i = 0; i < e.getLength(); i += 1) {
        num[i] ^= QRMath.gexp(QRMath.glog(e.getAt(i) ) + ratio);
      }

      // recursive call
      return qrPolynomial(num, 0).mod(e);
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // QRRSBlock
  //---------------------------------------------------------------------

  var QRRSBlock = function() {

    var RS_BLOCK_TABLE = [

      // L
      // M
      // Q
      // H

      // 1
      [1, 26, 19],
      [1, 26, 16],
      [1, 26, 13],
      [1, 26, 9],

      // 2
      [1, 44, 34],
      [1, 44, 28],
      [1, 44, 22],
      [1, 44, 16],

      // 3
      [1, 70, 55],
      [1, 70, 44],
      [2, 35, 17],
      [2, 35, 13],

      // 4
      [1, 100, 80],
      [2, 50, 32],
      [2, 50, 24],
      [4, 25, 9],

      // 5
      [1, 134, 108],
      [2, 67, 43],
      [2, 33, 15, 2, 34, 16],
      [2, 33, 11, 2, 34, 12],

      // 6
      [2, 86, 68],
      [4, 43, 27],
      [4, 43, 19],
      [4, 43, 15],

      // 7
      [2, 98, 78],
      [4, 49, 31],
      [2, 32, 14, 4, 33, 15],
      [4, 39, 13, 1, 40, 14],

      // 8
      [2, 121, 97],
      [2, 60, 38, 2, 61, 39],
      [4, 40, 18, 2, 41, 19],
      [4, 40, 14, 2, 41, 15],

      // 9
      [2, 146, 116],
      [3, 58, 36, 2, 59, 37],
      [4, 36, 16, 4, 37, 17],
      [4, 36, 12, 4, 37, 13],

      // 10
      [2, 86, 68, 2, 87, 69],
      [4, 69, 43, 1, 70, 44],
      [6, 43, 19, 2, 44, 20],
      [6, 43, 15, 2, 44, 16],

      // 11
      [4, 101, 81],
      [1, 80, 50, 4, 81, 51],
      [4, 50, 22, 4, 51, 23],
      [3, 36, 12, 8, 37, 13],

      // 12
      [2, 116, 92, 2, 117, 93],
      [6, 58, 36, 2, 59, 37],
      [4, 46, 20, 6, 47, 21],
      [7, 42, 14, 4, 43, 15],

      // 13
      [4, 133, 107],
      [8, 59, 37, 1, 60, 38],
      [8, 44, 20, 4, 45, 21],
      [12, 33, 11, 4, 34, 12],

      // 14
      [3, 145, 115, 1, 146, 116],
      [4, 64, 40, 5, 65, 41],
      [11, 36, 16, 5, 37, 17],
      [11, 36, 12, 5, 37, 13],

      // 15
      [5, 109, 87, 1, 110, 88],
      [5, 65, 41, 5, 66, 42],
      [5, 54, 24, 7, 55, 25],
      [11, 36, 12, 7, 37, 13],

      // 16
      [5, 122, 98, 1, 123, 99],
      [7, 73, 45, 3, 74, 46],
      [15, 43, 19, 2, 44, 20],
      [3, 45, 15, 13, 46, 16],

      // 17
      [1, 135, 107, 5, 136, 108],
      [10, 74, 46, 1, 75, 47],
      [1, 50, 22, 15, 51, 23],
      [2, 42, 14, 17, 43, 15],

      // 18
      [5, 150, 120, 1, 151, 121],
      [9, 69, 43, 4, 70, 44],
      [17, 50, 22, 1, 51, 23],
      [2, 42, 14, 19, 43, 15],

      // 19
      [3, 141, 113, 4, 142, 114],
      [3, 70, 44, 11, 71, 45],
      [17, 47, 21, 4, 48, 22],
      [9, 39, 13, 16, 40, 14],

      // 20
      [3, 135, 107, 5, 136, 108],
      [3, 67, 41, 13, 68, 42],
      [15, 54, 24, 5, 55, 25],
      [15, 43, 15, 10, 44, 16],

      // 21
      [4, 144, 116, 4, 145, 117],
      [17, 68, 42],
      [17, 50, 22, 6, 51, 23],
      [19, 46, 16, 6, 47, 17],

      // 22
      [2, 139, 111, 7, 140, 112],
      [17, 74, 46],
      [7, 54, 24, 16, 55, 25],
      [34, 37, 13],

      // 23
      [4, 151, 121, 5, 152, 122],
      [4, 75, 47, 14, 76, 48],
      [11, 54, 24, 14, 55, 25],
      [16, 45, 15, 14, 46, 16],

      // 24
      [6, 147, 117, 4, 148, 118],
      [6, 73, 45, 14, 74, 46],
      [11, 54, 24, 16, 55, 25],
      [30, 46, 16, 2, 47, 17],

      // 25
      [8, 132, 106, 4, 133, 107],
      [8, 75, 47, 13, 76, 48],
      [7, 54, 24, 22, 55, 25],
      [22, 45, 15, 13, 46, 16],

      // 26
      [10, 142, 114, 2, 143, 115],
      [19, 74, 46, 4, 75, 47],
      [28, 50, 22, 6, 51, 23],
      [33, 46, 16, 4, 47, 17],

      // 27
      [8, 152, 122, 4, 153, 123],
      [22, 73, 45, 3, 74, 46],
      [8, 53, 23, 26, 54, 24],
      [12, 45, 15, 28, 46, 16],

      // 28
      [3, 147, 117, 10, 148, 118],
      [3, 73, 45, 23, 74, 46],
      [4, 54, 24, 31, 55, 25],
      [11, 45, 15, 31, 46, 16],

      // 29
      [7, 146, 116, 7, 147, 117],
      [21, 73, 45, 7, 74, 46],
      [1, 53, 23, 37, 54, 24],
      [19, 45, 15, 26, 46, 16],

      // 30
      [5, 145, 115, 10, 146, 116],
      [19, 75, 47, 10, 76, 48],
      [15, 54, 24, 25, 55, 25],
      [23, 45, 15, 25, 46, 16],

      // 31
      [13, 145, 115, 3, 146, 116],
      [2, 74, 46, 29, 75, 47],
      [42, 54, 24, 1, 55, 25],
      [23, 45, 15, 28, 46, 16],

      // 32
      [17, 145, 115],
      [10, 74, 46, 23, 75, 47],
      [10, 54, 24, 35, 55, 25],
      [19, 45, 15, 35, 46, 16],

      // 33
      [17, 145, 115, 1, 146, 116],
      [14, 74, 46, 21, 75, 47],
      [29, 54, 24, 19, 55, 25],
      [11, 45, 15, 46, 46, 16],

      // 34
      [13, 145, 115, 6, 146, 116],
      [14, 74, 46, 23, 75, 47],
      [44, 54, 24, 7, 55, 25],
      [59, 46, 16, 1, 47, 17],

      // 35
      [12, 151, 121, 7, 152, 122],
      [12, 75, 47, 26, 76, 48],
      [39, 54, 24, 14, 55, 25],
      [22, 45, 15, 41, 46, 16],

      // 36
      [6, 151, 121, 14, 152, 122],
      [6, 75, 47, 34, 76, 48],
      [46, 54, 24, 10, 55, 25],
      [2, 45, 15, 64, 46, 16],

      // 37
      [17, 152, 122, 4, 153, 123],
      [29, 74, 46, 14, 75, 47],
      [49, 54, 24, 10, 55, 25],
      [24, 45, 15, 46, 46, 16],

      // 38
      [4, 152, 122, 18, 153, 123],
      [13, 74, 46, 32, 75, 47],
      [48, 54, 24, 14, 55, 25],
      [42, 45, 15, 32, 46, 16],

      // 39
      [20, 147, 117, 4, 148, 118],
      [40, 75, 47, 7, 76, 48],
      [43, 54, 24, 22, 55, 25],
      [10, 45, 15, 67, 46, 16],

      // 40
      [19, 148, 118, 6, 149, 119],
      [18, 75, 47, 31, 76, 48],
      [34, 54, 24, 34, 55, 25],
      [20, 45, 15, 61, 46, 16]
    ];

    var qrRSBlock = function(totalCount, dataCount) {
      var _this = {};
      _this.totalCount = totalCount;
      _this.dataCount = dataCount;
      return _this;
    };

    var _this = {};

    var getRsBlockTable = function(typeNumber, errorCorrectionLevel) {

      switch(errorCorrectionLevel) {
      case QRErrorCorrectionLevel.L :
        return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 0];
      case QRErrorCorrectionLevel.M :
        return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 1];
      case QRErrorCorrectionLevel.Q :
        return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 2];
      case QRErrorCorrectionLevel.H :
        return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 3];
      default :
        return undefined;
      }
    };

    _this.getRSBlocks = function(typeNumber, errorCorrectionLevel) {

      var rsBlock = getRsBlockTable(typeNumber, errorCorrectionLevel);

      if (typeof rsBlock == 'undefined') {
        throw 'bad rs block @ typeNumber:' + typeNumber +
            '/errorCorrectionLevel:' + errorCorrectionLevel;
      }

      var length = rsBlock.length / 3;

      var list = [];

      for (var i = 0; i < length; i += 1) {

        var count = rsBlock[i * 3 + 0];
        var totalCount = rsBlock[i * 3 + 1];
        var dataCount = rsBlock[i * 3 + 2];

        for (var j = 0; j < count; j += 1) {
          list.push(qrRSBlock(totalCount, dataCount) );
        }
      }

      return list;
    };

    return _this;
  }();

  //---------------------------------------------------------------------
  // qrBitBuffer
  //---------------------------------------------------------------------

  var qrBitBuffer = function() {

    var _buffer = [];
    var _length = 0;

    var _this = {};

    _this.getBuffer = function() {
      return _buffer;
    };

    _this.getAt = function(index) {
      var bufIndex = Math.floor(index / 8);
      return ( (_buffer[bufIndex] >>> (7 - index % 8) ) & 1) == 1;
    };

    _this.put = function(num, length) {
      for (var i = 0; i < length; i += 1) {
        _this.putBit( ( (num >>> (length - i - 1) ) & 1) == 1);
      }
    };

    _this.getLengthInBits = function() {
      return _length;
    };

    _this.putBit = function(bit) {

      var bufIndex = Math.floor(_length / 8);
      if (_buffer.length <= bufIndex) {
        _buffer.push(0);
      }

      if (bit) {
        _buffer[bufIndex] |= (0x80 >>> (_length % 8) );
      }

      _length += 1;
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // qrNumber
  //---------------------------------------------------------------------

  var qrNumber = function(data) {

    var _mode = QRMode.MODE_NUMBER;
    var _data = data;

    var _this = {};

    _this.getMode = function() {
      return _mode;
    };

    _this.getLength = function(buffer) {
      return _data.length;
    };

    _this.write = function(buffer) {

      var data = _data;

      var i = 0;

      while (i + 2 < data.length) {
        buffer.put(strToNum(data.substring(i, i + 3) ), 10);
        i += 3;
      }

      if (i < data.length) {
        if (data.length - i == 1) {
          buffer.put(strToNum(data.substring(i, i + 1) ), 4);
        } else if (data.length - i == 2) {
          buffer.put(strToNum(data.substring(i, i + 2) ), 7);
        }
      }
    };

    var strToNum = function(s) {
      var num = 0;
      for (var i = 0; i < s.length; i += 1) {
        num = num * 10 + chatToNum(s.charAt(i) );
      }
      return num;
    };

    var chatToNum = function(c) {
      if ('0' <= c && c <= '9') {
        return c.charCodeAt(0) - '0'.charCodeAt(0);
      }
      throw 'illegal char :' + c;
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // qrAlphaNum
  //---------------------------------------------------------------------

  var qrAlphaNum = function(data) {

    var _mode = QRMode.MODE_ALPHA_NUM;
    var _data = data;

    var _this = {};

    _this.getMode = function() {
      return _mode;
    };

    _this.getLength = function(buffer) {
      return _data.length;
    };

    _this.write = function(buffer) {

      var s = _data;

      var i = 0;

      while (i + 1 < s.length) {
        buffer.put(
          getCode(s.charAt(i) ) * 45 +
          getCode(s.charAt(i + 1) ), 11);
        i += 2;
      }

      if (i < s.length) {
        buffer.put(getCode(s.charAt(i) ), 6);
      }
    };

    var getCode = function(c) {

      if ('0' <= c && c <= '9') {
        return c.charCodeAt(0) - '0'.charCodeAt(0);
      } else if ('A' <= c && c <= 'Z') {
        return c.charCodeAt(0) - 'A'.charCodeAt(0) + 10;
      } else {
        switch (c) {
        case ' ' : return 36;
        case '$' : return 37;
        case '%' : return 38;
        case '*' : return 39;
        case '+' : return 40;
        case '-' : return 41;
        case '.' : return 42;
        case '/' : return 43;
        case ':' : return 44;
        default :
          throw 'illegal char :' + c;
        }
      }
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // qr8BitByte
  //---------------------------------------------------------------------

  var qr8BitByte = function(data) {

    var _mode = QRMode.MODE_8BIT_BYTE;
    var _data = data;
    var _bytes = qrcode.stringToBytes(data);

    var _this = {};

    _this.getMode = function() {
      return _mode;
    };

    _this.getLength = function(buffer) {
      return _bytes.length;
    };

    _this.write = function(buffer) {
      for (var i = 0; i < _bytes.length; i += 1) {
        buffer.put(_bytes[i], 8);
      }
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // qrKanji
  //---------------------------------------------------------------------

  var qrKanji = function(data) {

    var _mode = QRMode.MODE_KANJI;
    var _data = data;

    var stringToBytes = qrcode.stringToBytesFuncs['SJIS'];
    if (!stringToBytes) {
      throw 'sjis not supported.';
    }
    !function(c, code) {
      // self test for sjis support.
      var test = stringToBytes(c);
      if (test.length != 2 || ( (test[0] << 8) | test[1]) != code) {
        throw 'sjis not supported.';
      }
    }('\u53cb', 0x9746);

    var _bytes = stringToBytes(data);

    var _this = {};

    _this.getMode = function() {
      return _mode;
    };

    _this.getLength = function(buffer) {
      return ~~(_bytes.length / 2);
    };

    _this.write = function(buffer) {

      var data = _bytes;

      var i = 0;

      while (i + 1 < data.length) {

        var c = ( (0xff & data[i]) << 8) | (0xff & data[i + 1]);

        if (0x8140 <= c && c <= 0x9FFC) {
          c -= 0x8140;
        } else if (0xE040 <= c && c <= 0xEBBF) {
          c -= 0xC140;
        } else {
          throw 'illegal char at ' + (i + 1) + '/' + c;
        }

        c = ( (c >>> 8) & 0xff) * 0xC0 + (c & 0xff);

        buffer.put(c, 13);

        i += 2;
      }

      if (i < data.length) {
        throw 'illegal char at ' + (i + 1);
      }
    };

    return _this;
  };

  //=====================================================================
  // GIF Support etc.
  //

  //---------------------------------------------------------------------
  // byteArrayOutputStream
  //---------------------------------------------------------------------

  var byteArrayOutputStream = function() {

    var _bytes = [];

    var _this = {};

    _this.writeByte = function(b) {
      _bytes.push(b & 0xff);
    };

    _this.writeShort = function(i) {
      _this.writeByte(i);
      _this.writeByte(i >>> 8);
    };

    _this.writeBytes = function(b, off, len) {
      off = off || 0;
      len = len || b.length;
      for (var i = 0; i < len; i += 1) {
        _this.writeByte(b[i + off]);
      }
    };

    _this.writeString = function(s) {
      for (var i = 0; i < s.length; i += 1) {
        _this.writeByte(s.charCodeAt(i) );
      }
    };

    _this.toByteArray = function() {
      return _bytes;
    };

    _this.toString = function() {
      var s = '';
      s += '[';
      for (var i = 0; i < _bytes.length; i += 1) {
        if (i > 0) {
          s += ',';
        }
        s += _bytes[i];
      }
      s += ']';
      return s;
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // base64EncodeOutputStream
  //---------------------------------------------------------------------

  var base64EncodeOutputStream = function() {

    var _buffer = 0;
    var _buflen = 0;
    var _length = 0;
    var _base64 = '';

    var _this = {};

    var writeEncoded = function(b) {
      _base64 += String.fromCharCode(encode(b & 0x3f) );
    };

    var encode = function(n) {
      if (n < 0) {
        // error.
      } else if (n < 26) {
        return 0x41 + n;
      } else if (n < 52) {
        return 0x61 + (n - 26);
      } else if (n < 62) {
        return 0x30 + (n - 52);
      } else if (n == 62) {
        return 0x2b;
      } else if (n == 63) {
        return 0x2f;
      }
      throw 'n:' + n;
    };

    _this.writeByte = function(n) {

      _buffer = (_buffer << 8) | (n & 0xff);
      _buflen += 8;
      _length += 1;

      while (_buflen >= 6) {
        writeEncoded(_buffer >>> (_buflen - 6) );
        _buflen -= 6;
      }
    };

    _this.flush = function() {

      if (_buflen > 0) {
        writeEncoded(_buffer << (6 - _buflen) );
        _buffer = 0;
        _buflen = 0;
      }

      if (_length % 3 != 0) {
        // padding
        var padlen = 3 - _length % 3;
        for (var i = 0; i < padlen; i += 1) {
          _base64 += '=';
        }
      }
    };

    _this.toString = function() {
      return _base64;
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // base64DecodeInputStream
  //---------------------------------------------------------------------

  var base64DecodeInputStream = function(str) {

    var _str = str;
    var _pos = 0;
    var _buffer = 0;
    var _buflen = 0;

    var _this = {};

    _this.read = function() {

      while (_buflen < 8) {

        if (_pos >= _str.length) {
          if (_buflen == 0) {
            return -1;
          }
          throw 'unexpected end of file./' + _buflen;
        }

        var c = _str.charAt(_pos);
        _pos += 1;

        if (c == '=') {
          _buflen = 0;
          return -1;
        } else if (c.match(/^\s$/) ) {
          // ignore if whitespace.
          continue;
        }

        _buffer = (_buffer << 6) | decode(c.charCodeAt(0) );
        _buflen += 6;
      }

      var n = (_buffer >>> (_buflen - 8) ) & 0xff;
      _buflen -= 8;
      return n;
    };

    var decode = function(c) {
      if (0x41 <= c && c <= 0x5a) {
        return c - 0x41;
      } else if (0x61 <= c && c <= 0x7a) {
        return c - 0x61 + 26;
      } else if (0x30 <= c && c <= 0x39) {
        return c - 0x30 + 52;
      } else if (c == 0x2b) {
        return 62;
      } else if (c == 0x2f) {
        return 63;
      } else {
        throw 'c:' + c;
      }
    };

    return _this;
  };

  //---------------------------------------------------------------------
  // gifImage (B/W)
  //---------------------------------------------------------------------

  var gifImage = function(width, height) {

    var _width = width;
    var _height = height;
    var _data = new Array(width * height);

    var _this = {};

    _this.setPixel = function(x, y, pixel) {
      _data[y * _width + x] = pixel;
    };

    _this.write = function(out) {

      //---------------------------------
      // GIF Signature

      out.writeString('GIF87a');

      //---------------------------------
      // Screen Descriptor

      out.writeShort(_width);
      out.writeShort(_height);

      out.writeByte(0x80); // 2bit
      out.writeByte(0);
      out.writeByte(0);

      //---------------------------------
      // Global Color Map

      // black
      out.writeByte(0x00);
      out.writeByte(0x00);
      out.writeByte(0x00);

      // white
      out.writeByte(0xff);
      out.writeByte(0xff);
      out.writeByte(0xff);

      //---------------------------------
      // Image Descriptor

      out.writeString(',');
      out.writeShort(0);
      out.writeShort(0);
      out.writeShort(_width);
      out.writeShort(_height);
      out.writeByte(0);

      //---------------------------------
      // Local Color Map

      //---------------------------------
      // Raster Data

      var lzwMinCodeSize = 2;
      var raster = getLZWRaster(lzwMinCodeSize);

      out.writeByte(lzwMinCodeSize);

      var offset = 0;

      while (raster.length - offset > 255) {
        out.writeByte(255);
        out.writeBytes(raster, offset, 255);
        offset += 255;
      }

      out.writeByte(raster.length - offset);
      out.writeBytes(raster, offset, raster.length - offset);
      out.writeByte(0x00);

      //---------------------------------
      // GIF Terminator
      out.writeString(';');
    };

    var bitOutputStream = function(out) {

      var _out = out;
      var _bitLength = 0;
      var _bitBuffer = 0;

      var _this = {};

      _this.write = function(data, length) {

        if ( (data >>> length) != 0) {
          throw 'length over';
        }

        while (_bitLength + length >= 8) {
          _out.writeByte(0xff & ( (data << _bitLength) | _bitBuffer) );
          length -= (8 - _bitLength);
          data >>>= (8 - _bitLength);
          _bitBuffer = 0;
          _bitLength = 0;
        }

        _bitBuffer = (data << _bitLength) | _bitBuffer;
        _bitLength = _bitLength + length;
      };

      _this.flush = function() {
        if (_bitLength > 0) {
          _out.writeByte(_bitBuffer);
        }
      };

      return _this;
    };

    var getLZWRaster = function(lzwMinCodeSize) {

      var clearCode = 1 << lzwMinCodeSize;
      var endCode = (1 << lzwMinCodeSize) + 1;
      var bitLength = lzwMinCodeSize + 1;

      // Setup LZWTable
      var table = lzwTable();

      for (var i = 0; i < clearCode; i += 1) {
        table.add(String.fromCharCode(i) );
      }
      table.add(String.fromCharCode(clearCode) );
      table.add(String.fromCharCode(endCode) );

      var byteOut = byteArrayOutputStream();
      var bitOut = bitOutputStream(byteOut);

      // clear code
      bitOut.write(clearCode, bitLength);

      var dataIndex = 0;

      var s = String.fromCharCode(_data[dataIndex]);
      dataIndex += 1;

      while (dataIndex < _data.length) {

        var c = String.fromCharCode(_data[dataIndex]);
        dataIndex += 1;

        if (table.contains(s + c) ) {

          s = s + c;

        } else {

          bitOut.write(table.indexOf(s), bitLength);

          if (table.size() < 0xfff) {

            if (table.size() == (1 << bitLength) ) {
              bitLength += 1;
            }

            table.add(s + c);
          }

          s = c;
        }
      }

      bitOut.write(table.indexOf(s), bitLength);

      // end code
      bitOut.write(endCode, bitLength);

      bitOut.flush();

      return byteOut.toByteArray();
    };

    var lzwTable = function() {

      var _map = {};
      var _size = 0;

      var _this = {};

      _this.add = function(key) {
        if (_this.contains(key) ) {
          throw 'dup key:' + key;
        }
        _map[key] = _size;
        _size += 1;
      };

      _this.size = function() {
        return _size;
      };

      _this.indexOf = function(key) {
        return _map[key];
      };

      _this.contains = function(key) {
        return typeof _map[key] != 'undefined';
      };

      return _this;
    };

    return _this;
  };

  var createDataURL = function(width, height, getPixel) {
    var gif = gifImage(width, height);
    for (var y = 0; y < height; y += 1) {
      for (var x = 0; x < width; x += 1) {
        gif.setPixel(x, y, getPixel(x, y) );
      }
    }

    var b = byteArrayOutputStream();
    gif.write(b);

    var base64 = base64EncodeOutputStream();
    var bytes = b.toByteArray();
    for (var i = 0; i < bytes.length; i += 1) {
      base64.writeByte(bytes[i]);
    }
    base64.flush();

    return 'data:image/gif;base64,' + base64;
  };

  //---------------------------------------------------------------------
  // returns qrcode function.

  return qrcode;
}();

// multibyte support
!function() {

  qrcode.stringToBytesFuncs['UTF-8'] = function(s) {
    // http://stackoverflow.com/questions/18729405/how-to-convert-utf8-string-to-byte-array
    function toUTF8Array(str) {
      var utf8 = [];
      for (var i=0; i < str.length; i++) {
        var charcode = str.charCodeAt(i);
        if (charcode < 0x80) utf8.push(charcode);
        else if (charcode < 0x800) {
          utf8.push(0xc0 | (charcode >> 6),
              0x80 | (charcode & 0x3f));
        }
        else if (charcode < 0xd800 || charcode >= 0xe000) {
          utf8.push(0xe0 | (charcode >> 12),
              0x80 | ((charcode>>6) & 0x3f),
              0x80 | (charcode & 0x3f));
        }
        // surrogate pair
        else {
          i++;
          // UTF-16 encodes 0x10000-0x10FFFF by
          // subtracting 0x10000 and splitting the
          // 20 bits of 0x0-0xFFFFF into two halves
          charcode = 0x10000 + (((charcode & 0x3ff)<<10)
            | (str.charCodeAt(i) & 0x3ff));
          utf8.push(0xf0 | (charcode >>18),
              0x80 | ((charcode>>12) & 0x3f),
              0x80 | ((charcode>>6) & 0x3f),
              0x80 | (charcode & 0x3f));
        }
      }
      return utf8;
    }
    return toUTF8Array(s);
  };

}();

(function (factory) {
  if (typeof define === 'function' && define.amd) {
      define([], factory);
  } else if (typeof exports === 'object') {
      module.exports = factory();
  }
}(function () {
    return qrcode;
}));

'use strict';
const VER='1.0.0',KEY='qimma.v1',MAIL='walzainn@gmail.com';
const $=(s,r=document)=>r.querySelector(s),$$=(s,r=document)=>[...r.querySelectorAll(s)];
const esc=s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const el=(h)=>{const t=document.createElement('template');t.innerHTML=h.trim();return t.content.firstElementChild};
const shuf=a=>{a=[...a];for(let i=a.length;i-->1;){const j=Math.random()*(i+1)|0;[a[i],a[j]]=[a[j],a[i]]}return a};
const pick=(a,n)=>shuf(a).slice(0,n),range=n=>[...Array(n).keys()];
const day=(d=new Date())=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const plus=n=>{const d=new Date();d.setDate(d.getDate()+n);return day(d)};
const COL=['#6fe0cf','#a9dc76','#ffc873','#ff9a7c','#cfe3ff'];
const IC=Object.fromEntries(Object.entries({map:'M3 20 9.5 7l4 7 2.5-4L21 20Z',gym:'M4 9v6M7 6v12M17 6v12M20 9v6M7 12h10',book:'M12 6c-2-1.6-5-2-8-2v14c3 0 6 .4 8 2 2-1.6 5-2 8-2V4c-3 0-6 .4-8 2Zm0 0v14',cert:'M4 4h16v11H4ZM8 8h8M8 11h5M15 15v6l2-1.4 2 1.4v-6',play:'M8 5v14l11-7Z',pause:'M8 5v14M16 5v14',x:'M6 6l12 12M18 6 6 18',ok:'M5 12.5l4.5 4.5L19 7.5',lock:'M6 11h12v9H6ZM9 11V8a3 3 0 0 1 6 0v3',star:'M12 3.5l2.6 5.5 6 .8-4.4 4.2 1.1 6L12 17l-5.3 3 1.1-6L3.400 9.800l6-.8Z',fire:'M12 3c1 4 5 5.500 5 10.500A5 5 0 0 1 12 21a5 5 0 0 1-5-5.500C7 13 9 12 9 9c1.500.5 2.500 1.500 3 3 1-2.500 1-5.500 0-9Z',flag:'M6 21V4h11l-2 4 2 4H6',mic:'M12 4a2.500 2.500 0 0 1 2.500 2.500v5a2.500 2.500 0 0 1-5 0v-5A2.500 2.500 0 0 1 12 4ZM6 11a6 6 0 0 0 12 0M12 17v4',ear:'M7 10a5 5 0 0 1 10 0c0 4-3.500 4-3.500 7.500a2.700 2.700 0 0 1-5 1M10 10.500a2 2 0 0 1 4 0c0 1.500-1.500 2-1.500 3',clock:'M12 7v5l3 2M12 3.500a8.500 8.500 0 1 0 0 17 8.500 8.500 0 0 0 0-17',down:'M12 4v11M7.500 11l4.500 4.500L16.500 11M5 20h14',share:'M7 12h.01M17 6h.01M17 18h.01M8.500 11l7-4M8.500 13l7 4',pen:'M4 20l1-4L16 5l3 3L8 19ZM14 7l3 3',redo:'M19 12a7 7 0 1 1-2-5M17 3v4.500h-4.500',gear:'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6M12 3v3M12 18v3M3 12h3M18 12h3M5.600 5.600l2.100 2.100M16.300 16.300l2.100 2.100M18.400 5.600l-2.100 2.100M7.700 16.300l-2.100 2.100',table:'M4 5h16v14H4ZM4 10h16M10 5v14',chat:'M4 5h16v11H10l-4 4v-4H4Z',bulb:'M9 17h6M10 20h4M12 4a5.500 5.500 0 0 0-3 10v3h6v-3a5.500 5.500 0 0 0-3-10Z',spark:'M12 3v18M3 12h18M6 6l12 12M18 6 6 18'}).map(([k,d])=>[k,`<svg viewBox="0 0 24 24" fill="${['play','star','fire'].includes(k)?'currentColor':'none'}" stroke="currentColor" stroke-width="1.900" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`]));

/* ---------- الحفظ ---------- */
const blank=()=>({v:1,t:0,name:'',xp:0,days:{},open:0,start:0,done:{},pass:{},tries:{},certs:[],box:{},miss:{},goal:40,sprint:0,snd:1,lite:0,demo:0,exam:null,best:0});
let S=blank(),mem=false,cloud=null;
const fix=o=>{const b=blank();for(const k in b)if(o&&typeof o[k]===typeof b[k]&&o[k]!==null||k==='exam'&&o&&o[k])b[k]=o[k];return b};
try{const r=localStorage.getItem(KEY);if(r)S=fix(JSON.parse(r))}catch{mem=true}
let ct;function save(){S.t=Date.now();try{localStorage.setItem(KEY,JSON.stringify(S));mem=false}catch{mem=true}
 if(cloud){clearTimeout(ct);ct=setTimeout(()=>cloud.set({j:JSON.stringify(S),t:S.t}).catch(()=>{}),1500)}}
async function link(){try{if(!window.claude?.use)return;const db=await claude.use('db'),u=await claude.use('user');if(!db||!u)return;const id=await u.id();if(!id)return;
 const d=db.doc('data/users/'+id+'/state/main'),s=await d.get();if(s.metadata?.fromCache&&!s.exists)return;
 if(s.exists&&s.data().t>S.t&&(!busy()||$('#who'))){S=fix(JSON.parse(s.data().j));try{localStorage.setItem(KEY,JSON.stringify(S))}catch{}closeOver(true);boot()}cloud=d;if(S.t)save()}catch{}}
const busy=()=>!!$('.over');
function gain(n){S.xp+=n;const d=day();S.days[d]=(S.days[d]||0)+n;save()}
function streak(){let n=0,i=S.days[day()]?0:-1;while(S.days[plus(i)]){n++;i--}return n}
const nDone=l=>range(5).filter(j=>S.done[l+'-'+j]).length;
const prog=()=>(LEVELS.reduce((a,L,i)=>a+(S.pass[L.id]||i<S.open?1:nDone(i)/6),0))/5;

/* ---------- الصوت ---------- */
let AC,buf={},now=null;
const ac=()=>{AC=AC||new (window.AudioContext||window.webkitAudioContext)();if(AC.state==='suspended')AC.resume();return AC};
async function getBuf(n){if(buf[n])return buf[n];let ab;const t=document.getElementById('a-'+n);
 if(t){const b=atob(t.textContent.trim()),u=new Uint8Array(b.length);for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i);ab=u.buffer}
 else{const r=await fetch('audio/'+n+'.mp3');if(!r.ok)throw 0;ab=await r.arrayBuffer()}
 const k=Object.keys(buf);if(k.length>4)delete buf[k[0]];
 return buf[n]=await new Promise((ok,no)=>{const p=ac().decodeAudioData(ab,ok,no);p?.catch?.(no)})}
function stop(){if(now){now.dead=1;try{now.src?.stop()}catch{}clearTimeout(now.tm);now.end?.();now=null}try{speechSynthesis.cancel()}catch{}}
// يشغّل المقاطع من a إلى b متصلة. cb تُستدعى عند كل مقطع، والوعد ينتهي بـ true إن اكتمل التشغيل
async function say(n,a,b=a,cb){stop();const me=now={};const T=TIMES[n];ac();
 try{const B=await getBuf(n);if(me.dead)return false;const st=T[a][0],en=T[b][0]+T[b][1]+.12,s=AC.createBufferSource();s.buffer=B;s.connect(AC.destination);me.src=s;const t0=AC.currentTime+.03;s.start(t0,st,en-st);
  if(cb){let i=a;const tick=()=>{if(me.dead)return;const p=AC.currentTime-t0+st;while(i<=b&&p>=T[i][0]-.05)cb(i++);if(i<=b)me.tm=setTimeout(tick,90)};tick()}
  return await new Promise(r=>{me.end=()=>r(false);s.onended=()=>{if(!me.dead){now=null;r(true)}}})}
 catch{if(!me.dead)toast('تعذر تشغيل الصوت. تحقق من الاتصال ثم أعد المحاولة.');if(now===me)now=null;return null}}
function beep(ok){if(!S.snd)return;try{const c=ac();(ok?[660,880]:[220,185]).forEach((f,i)=>{const o=c.createOscillator(),g=c.createGain(),t=c.currentTime+i*.1;o.type='sine';o.frequency.value=f;g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.13,t+.015);g.gain.exponentialRampToValueAtTime(.001,t+.22);o.connect(g).connect(c.destination);o.start(t);o.stop(t+.25)})}catch{}}

/* ---------- عناصر عامة ---------- */
let tt;function toast(m){const t=$('#toast');t.textContent=m;t.classList.add('on');clearTimeout(tt);tt=setTimeout(()=>t.classList.remove('on'),3200)}
function ask(title,msg,yes,no='رجوع'){return new Promise(r=>{const d=el(`<div id="dlg" role="dialog" aria-modal="true"><div class="gl"><h2>${title}</h2><p>${msg}</p><button class="btn w" data-y>${yes}</button>${no?`<button class="btn gh w" data-n>${no}</button>`:''}</div></div>`);document.body.append(d);$('[data-y]',d).focus();d.onclick=e=>{const y=e.target.closest('[data-y]'),n=e.target.closest('[data-n]');if(y||n){d.remove();r(!!y)}}})}
const starsH=n=>`<span class="stars" aria-label="${n} من 3 نجوم">${[1,2,3].map(i=>`<span class="${i>n?'o':''}">${IC.star}</span>`).join('')}</span>`;
const bar=(p,c)=>`<div class="bar"${c?` style="--lv:${c}"`:''}><i style="transform:scaleX(${Math.max(0,Math.min(1,p))})"></i></div>`;
const E=s=>`<span class="en">${esc(s)}</span>`;
let leave=null;
function over(cls,html,onleave){closeOver(true);const o=el(`<div class="over ${cls}">${html}</div>`);document.body.append(o);document.body.style.overflow='hidden';leave=onleave||null;try{history.pushState({o:1},'')}catch{}return o}
function closeOver(q){stop();$('#dlg')?.remove();$$('.over').forEach(o=>o.remove());document.body.style.overflow='';leave=null;if(!q)render()}
addEventListener('popstate',()=>{if($('#dlg')){try{history.pushState({o:1},'')}catch{}return}if(busy()){if(leave){try{history.pushState({o:1},'')}catch{}leave()}else closeOver()}});

/* ---------- محرك الأسئلة ----------
 m اختيار، f صح/خطأ/غير مذكور، e كشف الخطأ، b بناء جملة، t كتابة، p ترقيم، x مطابقة */
const MARK=['','.',',','?',';'];
const norm=s=>s.trim().toLowerCase().replace(/[’‘`]/g,"'").replace(/[.!?]+$/,'').replace(/\s+/g,' ');
const ptok=s=>s.split(' ').map(w=>({w:w.replace(/[.,?!;]$/,'').toLowerCase(),c:/^[A-Z]/.test(w),m:MARK.indexOf((w.match(/[.,?!;]$/)||[''])[0])}));
const btok=s=>s.replace(/[.?!]$/,'').split(' ');
function make(q,x={}){const k=q[0],o={q,...x};if(k==='m')o.o=shuf(range(q[2].length));if(k==='b')o.o=shuf([...btok(q[2]),...(q[3]||[])]);if(k==='x'){o.l=shuf(range(q[1].length));o.r=shuf(range(q[1].length))}return o}
const answered=(o,a)=>{if(a==null)return false;const k=o.q[0];return k==='b'?a.length>0:k==='t'?!!a.trim():k==='p'?a.c.some(Boolean)||a.m.some(Boolean):k==='x'?a.d.length===o.q[1].length:true};
function grade(o,a){const q=o.q;if(!answered(o,a))return false;switch(q[0]){
 case'm':return a===0;case'f':return a===q[2];
 case'e':return a===q[1].split(' ').findIndex(w=>w.replace(/[.,?!;]/g,'')===q[2]);
 case'b':{const s=norm(a.map(i=>o.o[i]).join(' '));return[q[2],...(q[4]||[])].some(z=>norm(z)===s)}
 case't':return q[2].some(z=>norm(z)===norm(a));
 case'p':return[q[1],...(q[2]||[])].some(z=>ptok(z).every((t,i)=>t.c===a.c[i]&&t.m===a.m[i]));
 case'x':return a.e<=1}}
const FN={T:'True',F:'False',NG:'Not Given'};
const right=q=>({m:()=>q[2][0],f:()=>FN[q[2]],e:()=>q[2]+' ← '+q[3],b:()=>q[2],t:()=>q[2][0],p:()=>q[1],x:()=>''})[q[0]]();
const why=q=>({m:q[3],e:q[4],t:q[3],p:q[3]})[q[0]]||'';
const ASK={e:'اضغط الكلمة الخاطئة في الجملة',b:'رتّب الكلمات لتكوّن الجملة',t:'اكتب الكلمة الناقصة',p:'صحّح الجملة: اضغط الكلمة لتكبير حرفها الأول، واضغط المربع لاختيار علامة الترقيم',x:'طابق كل كلمة مع معناها'};
function qView(o,a,on,lock){const q=o.q,k=q[0],v=el('<div class="q"></div>');let h='';
 if(o.aud)h+=`<button class="ply" data-aud><span class="ic">${IC.play}</span><b>${o.audT||'اسمع ثم أجب'}</b></button>`;
 if(k==='m'){const ar=/[\u0600-\u06ff]/.test(q[2][0]);if(q[1])h+=`<p class="ask" dir="auto">${esc(q[1]).replace('___','<span style="display:inline-block;width:3.4em;border-bottom:3px solid var(--lv)">&nbsp;</span>')}</p>`;h+=`<div class="op">${o.o.map(i=>`<button data-i="${i}" class="${ar?'ar':''}">${esc(q[2][i])}</button>`).join('')}</div>`}
 if(k==='f')h+=`<p class="ask en">${esc(q[1])}</p><div class="op">${Object.keys(FN).map(i=>`<button data-i="${i}">${FN[i]}</button>`).join('')}</div>`;
 if(k==='e')h+=`<p class="hint">${ASK.e}</p><div class="chips line">${q[1].split(' ').map((w,i)=>`<button data-i="${i}">${esc(w)}</button>`).join('')}</div>`;
 if(k==='b')h+=(o.aud?'':`<p class="ask">${esc(q[1])}</p>`)+`<p class="hint">${ASK.b}</p><div class="chips line" data-line aria-label="جملتك"></div><div class="chips" data-bank>${o.o.map((w,i)=>`<button data-i="${i}">${esc(w)}</button>`).join('')}</div>`;
 if(k==='t')h+=`<p class="hint">${ASK.t}</p><p class="ask" dir="auto">${esc(q[1])}</p><input id="tx" dir="ltr" autocapitalize="off" autocomplete="off" autocorrect="off" spellcheck="false" aria-label="إجابتك" value="${esc(a||'')}">`;
 if(k==='p')h+=`<p class="hint">${ASK.p}</p><div class="chips line pq">${ptok(q[1]).map((t,i)=>`<button class="w" data-w="${i}">${esc(t.w)}</button><button class="k" data-k="${i}" aria-label="علامة بعد ${esc(t.w)}"></button>`).join('')}</div>`;
 if(k==='x')h+=`<p class="ask">${ASK.x}</p><div class="mx">${range(q[1].length).map(i=>`<button data-l="${o.l[i]}">${esc(q[1][o.l[i]][0])}</button><button data-r="${o.r[i]}" dir="rtl">${esc(q[1][o.r[i]][1])}</button>`).join('')}</div>`;
 v.innerHTML=h;
 const paint=()=>{if('mfe'.includes(k))$$('[data-i]',v).forEach(b=>{const s=a!=null&&b.dataset.i===String(a);b.classList.toggle('s',s);b.setAttribute('aria-pressed',s)});
  if(k==='b'){const L=$('[data-line]',v);L.innerHTML=(a||[]).map((i,n)=>`<button data-n="${n}">${esc(o.o[i])}</button>`).join('')+((a||[]).length?`<b>${q[2].slice(-1)}</b>`:'');$$('[data-bank] button',v).forEach((b,i)=>b.classList.toggle('u',(a||[]).includes(i)))}
  if(k==='p'&&a)ptok(q[1]).forEach((t,i)=>{const w=$(`[data-w="${i}"]`,v),m=$(`[data-k="${i}"]`,v);w.textContent=a.c[i]?t.w[0].toUpperCase()+t.w.slice(1):t.w;w.classList.toggle('s',a.c[i]);m.textContent=MARK[a.m[i]];m.classList.toggle('s',!!a.m[i])});
  if(k==='x'&&a)$$('.mx button',v).forEach(b=>{const l=b.dataset.l,r=b.dataset.r;b.classList.toggle('r',a.d.includes(+(l??r)));b.classList.toggle('s',l!=null&&a.s===+l&&!a.d.includes(+l))})};
 const set=x=>{a=x;paint();on(a)};
 v.onclick=e=>{const b=e.target.closest('button');if(!b)return;if('aud'in b.dataset){say(...o.aud);return}if(v.lock)return;const d=b.dataset;
  if(k==='m')set(+d.i);else if(k==='f')set(d.i);else if(k==='e')set(+d.i);
  else if(k==='b'){const c=[...(a||[])];if(d.n!=null)c.splice(+d.n,1);else if(!c.includes(+d.i))c.push(+d.i);set(c)}
  else if(k==='p'){const n=ptok(q[1]).length,c=a?{c:[...a.c],m:[...a.m]}:{c:Array(n).fill(false),m:Array(n).fill(0)};if(d.w!=null)c.c[d.w]=!c.c[d.w];else c.m[d.k]=(c.m[d.k]+1)%MARK.length;set(c)}
  else if(k==='x'){const c=a?{...a,d:[...a.d]}:{d:[],e:0,s:null};if(d.l!=null)c.s=+d.l;else if(c.s!=null&&!c.d.includes(+d.r)){if(c.s===+d.r){c.d.push(c.s);beep(1)}else{c.e++;beep(0);b.animate?.([{transform:'translateX(-5px)'},{transform:'translateX(5px)'},{transform:'none'}],160)}c.s=null}set(c)}};
 $('#tx',v)?.addEventListener('input',e=>{a=e.target.value;on(a)});
 v.reveal=ok=>{v.lock=true;if(k==='m')$$('.op button',v).forEach(b=>{if(b.dataset.i==='0')b.classList.add('r');else if(+b.dataset.i===a)b.classList.add('x')});if(k==='f')$$('.op button',v).forEach(b=>{if(b.dataset.i===q[2])b.classList.add('r');else if(b.dataset.i===a)b.classList.add('x')});const t=$('#tx',v);if(t){t.readOnly=true;t.blur()}};
 v.o=o;paint();return v}

/* ---------- جلسة تمارين ---------- */
function runner(host,items,{onDone,title,onBar}){let i=0,first={},a=null,view,checked=false;const total=items.length,queue=items.map((o,n)=>({o,n,re:0}));
 const step=()=>{stop();if(i>=queue.length){onDone(Object.values(first).filter(Boolean).length,total);return}
  const {o,re}=queue[i];a=null;checked=false;onBar?.(i/queue.length);
  host.innerHTML=`<div class="stack"><p class="mut">${re?'نعيد هذا السؤال حتى تتقنه':title||''}</p><div data-q></div></div>`;
  let F=$('.foot');F.innerHTML='<button class="btn w" data-go disabled>تحقق</button>';
  view=qView(o,null,x=>{a=x;$('[data-go]',F)&&!checked&&($('[data-go]',F).disabled=!answered(o,a));if(o.q[0]==='x'&&answered(o,a))check()});$('[data-q]',host).append(view);$('.over').scrollTop=0;
  if(o.q[0]==='x')$('[data-go]',F).hidden=true;if(o.aud)say(...o.aud);
  $('[data-go]',F).onclick=check;const tx=$('#tx',view);if(tx)tx.onkeydown=e=>{if(e.key==='Enter'&&answered(o,a))check()}};
 const check=()=>{if(checked)return;checked=true;const {o,n,re}=queue[i],ok=grade(o,a),F=$('.foot');if(!(n in first))first[n]=ok;beep(ok);view.reveal(ok);
  if(o.key){if(ok&&re===0)delete S.miss[o.key];else if(!ok)S.miss[o.key]=1}if(o.word)srs(o.word,ok);
  if(!ok&&re<2)queue.push({o:make(o.q,{key:o.key,aud:o.aud,audT:o.audT,word:o.word}),n,re:re+1});
  const r=right(o.q),w=why(o.q);F.innerHTML=`<div class="fb ${ok?'ok':'no'}" role="status"><b style="font-size:19px">${ok?['صحيح','أحسنت','إجابة دقيقة'][Math.random()*3|0]:'ليست هذه'}</b>${r&&(!ok||'ebp'.includes(o.q[0]))?`<p class="en" style="font-size:18px;font-weight:600;text-align:left">${esc(r)}</p>`:''}${w?`<p>${esc(w)}</p>`:''}<button class="btn w" data-n>متابعة</button></div>`;
  const nb=$('[data-n]',F);nb.onclick=()=>{i++;save();step()};nb.focus({preventScroll:true});save()};
 step()}
function srs(w,ok){const b=S.box[w]||{b:0,d:day()};b.b=ok?Math.min(6,b.b+1):1;b.d=plus([0,1,2,4,8,16,32][b.b]);S.box[w]=b}

/* ---------- الكلمات ---------- */
const WORDS=LEVELS.flatMap((L,l)=>L.lessons.flatMap((x,j)=>x.w.map((w,k)=>({en:w[0],ar:w[1],ex:w[2],l,j,k,job:`l${l}${j}`})))),WM=Object.fromEntries(WORDS.map(w=>[w.en,w]));
const others=(w,f)=>pick([...new Set(WORDS.filter(x=>x.en!==w.en&&x.ar!==w.ar&&Math.abs(x.l-w.l)<2).map(f))],3);
const qMean=w=>make(['m','ما معنى الكلمة التي سمعتها؟',[w.ar,...others(w,x=>x.ar)],`${w.en}: ${w.ar}`],{aud:[w.job,w.k*2],word:w.en});
const qWord=w=>make(['m',`أي كلمة تعني «${w.ar}»؟`,[w.en,...others(w,x=>x.en)],w.ex],{word:w.en});
const qDict=(l,j,n)=>{const s=LEVELS[l].lessons[j].g.ex[n][0];return /[,;]/.test(s)||s.split(' ').length>9||/[.?!] /.test(s)?null:make(['b','',s,[]],{aud:['l'+l+j,14+n],audT:'اسمع الجملة ثم ابنِها'})};

/* ---------- الدرس ---------- */
function lesson(l,j){const L=LEVELS[l],x=L.lessons[j],job='l'+l+j;let st=0;
 const o=over('',`<div class="lh"><button class="ic" data-x aria-label="خروج">${IC.x}</button><div class="g" data-bar></div><b class="en" style="color:var(--lv)">${L.id}</b></div><div class="lb"></div><div class="foot"></div>`,async()=>{if(await ask('تخرج من الدرس؟','يُحفظ الدرس بعد إكماله، وستبدأ من أوله حين تعود.','خروج','أكمل الدرس'))closeOver()});
 o.style.setProperty('--lv',COL[l]);const B=$('.lb',o),F=$('.foot',o),P=p=>$('[data-bar]',o).innerHTML=bar(p,COL[l]);$('[data-x]',o).onclick=()=>leave();
 const N=x.w.length,go=()=>{stop();o.scrollTop=0;
  if(st<N){const w=x.w[st];P(st/N*.25);B.innerHTML=`<p class="mut">كلمات الدرس · ${st+1} من ${N}</p><div class="gl word" style="margin-top:12px"><b>${esc(w[0])}</b><span class="ar">${esc(w[1])}</span><button class="btn gh" data-p>${IC.play} نطق الكلمة</button><p class="rd" style="font-size:22px">${esc(w[2])}</p><button class="btn gh" data-s>${IC.play} نطق الجملة</button></div>`;
   $('[data-p]',B).onclick=()=>say(job,st*2);$('[data-s]',B).onclick=()=>say(job,st*2+1);foot('التالي',st>0);say(job,st*2)}
  else if(st===N){P(.3);B.innerHTML=`<div class="stack"><p class="mut">قاعدة الدرس</p><h1 style="font-size:28px">${esc(x.g.h)}</h1><p style="font-size:17px;line-height:1.95">${esc(x.g.x)}</p>${x.g.ex.map((e,n)=>`<button class="ply" data-e="${n}"><span class="ic">${IC.play}</span><span><span class="en" style="font-size:19px;font-weight:600">${esc(e[0])}</span><br><span class="mut">${esc(e[1])}</span></span></button>`).join('')}</div>`;$$('[data-e]',B).forEach(b=>b.onclick=()=>say(job,14+ +b.dataset.e));foot('إلى القصة',true)}
  else if(st===N+1){P(.36);storyView(B,l,j);foot('إلى التمارين',true)}
  else{F.innerHTML='';const ws=shuf(x.w.map((w,k)=>WM[w[0]].job===job?WM[w[0]]:{en:w[0],ar:w[1],ex:w[2],l,j,k,job})),d=qDict(l,j,0)||qDict(l,j,1)||qDict(l,j,2);
   const wr=x.q.map((q,n)=>make(q,{key:`${l}-${j}-${n}`}));const it=[make(['x',ws.slice(0,4).map(w=>[w.en,w.ar])]),wr[0],wr[1],qMean(ws[4]),wr[3],wr[2],wr[5],qWord(ws[5]),wr[4],...(d?[d]:[]),wr[6],qMean(ws[6]),wr[7]];
   runner(B,it,{title:'تمارين الدرس',onBar:p=>P(.4+.6*p),onDone:(ok,t)=>fin(ok,t)})}};
 const foot=(t,back)=>{F.innerHTML=`<div class="row">${back?`<button class="btn gh" data-b>السابق</button>`:''}<button class="btn g" data-n>${t}</button></div>`;$('[data-n]',F).onclick=()=>{st++;go()};if(back)$('[data-b]',F).onclick=()=>{st--;go()}};
 const fin=(ok,t)=>{const r=ok/t,s=r>=.9?3:r>=.7?2:1,k=l+'-'+j,new1=!S.done[k];S.done[k]=Math.max(S.done[k]||0,s);x.w.forEach(w=>{if(!S.box[w[0]])S.box[w[0]]={b:1,d:plus(1)}});const pts=ok*2+(new1?10:0);gain(pts);
  P(1);const nx=j<4?L.lessons[j+1]:null;B.innerHTML=`<div class="stack" style="text-align:center;padding-top:7vh;justify-items:center"><div style="transform:scale(2.4);margin:22px">${starsH(s)}</div><h1>أكملت «${esc(x.t)}»</h1><p>${ok} من ${t} من المحاولة الأولى، وكسبت ${pts} نقطة.</p><div class="gl pad" style="width:100%"><p class="mut">${nx?'الحلقة القادمة من القصة':'أنهيت دروس المرحلة'}</p><p style="font-size:21px;font-weight:600" class="${nx?'en':''}">${nx?esc(nx.s.t):'بقي اختبار المستوى '+L.id+' لتعبر إلى ما بعدها'}</p></div></div>`;
  F.innerHTML=`<div class="stack" style="gap:10px"><button class="btn w" data-a>${nx?'الدرس التالي':'إلى الاختبار'}</button><button class="btn gh w" data-h>العودة إلى الرحلة</button></div>`;leave=null;$('[data-h]',F).onclick=()=>closeOver();$('[data-a]',F).onclick=()=>nx?lesson(l,j+1):examIntro(L.id)};
 go()}
const KNOWN=l=>WORDS.filter(w=>w.l<=l);
function storyView(B,l,j){const x=LEVELS[l].lessons[j],job='l'+l+j,ss=x.s.p.match(/[^.?!]+[.?!]+["']?\s*/g),tr=TR[''+l+j],ws=x.w;
 const mark=s=>{let h=esc(s);for(const w of ws){const b=w[0].split(' ')[0];h=h.replace(new RegExp('\\b('+b+'\\w{0,3})\\b','i'),`<u data-w="${esc(w[1])}">$1</u>`)}return h};
 B.innerHTML=`<div class="stack"><p class="mut">بوصلة جبل شمس · الحلقة ${l*5+j+1} من 25</p><h1 class="rd" style="font-size:32px">${esc(x.s.t)}</h1><button class="ply" data-all><span class="ic">${IC.play}</span><span><b>استمع إلى الحلقة</b><br><span class="mut">واضغط أي جملة لسماعها وحدها</span></span></button><p class="rd story gl pad">${ss.map((s,i)=>`<span data-s="${i}">${mark(s.trim())}</span>`).join(' ')}</p><p class="mut" data-t style="min-height:26px">الكلمات المنقّطة من درس اليوم. اضغطها لترى معناها.</p>${tr?`<details class="gl" style="padding:6px 18px"><summary>الترجمة العربية</summary><p style="padding-bottom:14px;line-height:2">${esc(tr)}</p></details>`:'<p class="mut">بدأت من هنا القراءة بالإنجليزية وحدها. مستواك يسمح بذلك.</p>'}</div>`;
 const hi=i=>{$$('.story .on',B).forEach(s=>s.classList.remove('on'));if(i!=null)$(`[data-s="${i}"]`,B)?.classList.add('on')};
 const all=$('[data-all]',B);all.onclick=async()=>{if(all.on){stop();return}all.on=1;$('.ic',all).innerHTML=IC.pause;await say(job,17,16+ss.length,i=>hi(i-17));all.on=0;$('.ic',all).innerHTML=IC.play;hi()};
 $('.story',B).onclick=async e=>{const u=e.target.closest('u'),s=e.target.closest('[data-s]');if(u){$('[data-t]',B).innerHTML=`${E(u.textContent)} : <b style="color:var(--ink)">${u.dataset.w}</b>`}if(s){const i=+s.dataset.s;await 0;const p=say(job,17+i);hi(i);if(await p)hi()}}}

/* ---------- الاختبارات ---------- */
const SEC={L:['Listening','الاستماع'],R:['Reading','القراءة'],U:['Use of English','اللغة والمفردات'],W:['Writing Accuracy','دقة الكتابة']};
function buildExam(id){const fin=id==='FINAL',E0=fin?FINAL:EXAMS[id],mk=(q,x)=>make(q,x);const Ls=fin?E0.L:[E0.L],Rs=fin?E0.R:[E0.R],W=E0.W;
 const byType=(t,n)=>pick(W.filter(q=>q[0]===t),n);
 const w=fin?[...byType('b',4),...byType('p',3),...byType('t',3)]:[...byType('b',2),...byType('p',2),...byType('t',1)];
 const U=[...pick(E0.U.filter(q=>q[0]==='m'),fin?10:7),...pick(E0.U.filter(q=>q[0]==='e'),fin?3:2),...pick(E0.U.filter(q=>q[0]==='t'),fin?2:1)];
 return{id,s:0,i:0,q:{L:Ls.flatMap((p,n)=>p.q.map(q=>mk(q,{p:n}))),R:Rs.flatMap((p,n)=>p.q.map(q=>mk(q,{p:n}))),U:U.map(q=>mk(q)),W:w.map(q=>mk(q))},a:{L:{},R:{},U:{},W:{}},fl:{},pl:{},out:0,end:Date.now()+(fin?60:25)*6e4,t0:Date.now(),demo:!!S.demo}}
const cnt=x=>Object.values(x.q).reduce((a,b)=>a+b.length,0);
const canExam=id=>id==='FINAL'?(S.demo||LEVELS.every((L,i)=>S.pass[L.id]||i<S.start)&&S.pass.C1):(S.demo||LEVELS.findIndex(L=>L.id===id)<=S.open);
function examIntro(id){const fin=id==='FINAL',n=fin?55:25;const o=over('exam',`<div class="eh"><div class="row sp"><b>${fin?'الاختبار النهائي الشامل':'اختبار المستوى '+E(id)}</b><button class="ic" data-x aria-label="إغلاق">${IC.x}</button></div></div><div class="lb"><div class="stack" style="gap:20px"><h1 class="en" style="font-size:32px;text-align:left">${fin?'Qimma Proficiency Test':'Qimma Level Test '+id}</h1><p>أربعة أقسام متتابعة، ${fin?'55 سؤالًا في 60 دقيقة':'25 سؤالًا في 25 دقيقة'}. الأسئلة لم تمر بك في الدروس، وتتبدل أسئلة اللغة والكتابة كل محاولة.</p><div>${Object.keys(SEC).map(k=>`<div class="li"><b class="g">${SEC[k][1]}<br><span class="en" style="font-size:15px;font-weight:400;color:var(--mut)">${SEC[k][0]}</span></b><span>${fin?{L:'15 سؤالًا',R:'15 سؤالًا',U:'15 سؤالًا',W:'10 أسئلة'}[k]:k==='U'?'10 أسئلة':'5 أسئلة'}</span></div>`).join('')}</div><div class="stack" style="gap:8px"><h2 style="font-size:20px">قواعد القاعة</h2><p>كل تسجيل يُسمع ${fin?'مرة واحدة فقط، كما في الاختبارات الرسمية':'مرتين كحد أقصى'}.</p><p>بعد إنهاء قسم لا يمكنك الرجوع إليه.</p><p>مغادرة الشاشة تُسجَّل. بعد المغادرة الثالثة يُسلَّم الاختبار تلقائيًا.</p><p>${fin?'الشهادة تبدأ من 50 من 100، ومستواها بحسب درجتك.':'النجاح من 70، مع 50 على الأقل في كل قسم.'} لا خصم على الإجابة الخاطئة.</p><p>الشهادة يصدرها برنامج قمّة بناءً على هذا الاختبار، ولا تحل محل شهادة IELTS حين تطلبها جهة رسمية.</p></div>${S.demo?'<p style="background:#ffe9c9;padding:12px 16px;border-radius:12px">وضع المعاينة مفعّل: الشهادة ستصدر بختم SAMPLE ولن تُحسب.</p>':''}<button class="btn w" data-go>ابدأ الاختبار</button></div></div>`);
 $('[data-x]',o).onclick=()=>closeOver();$('[data-go]',o).onclick=()=>{ac();if(!S.name){closeOver();who();toast('اكتب اسمك أولًا ليظهر في الشهادة');return}S.exam=buildExam(id);if(!S.demo)S.tries[id]=(S.tries[id]||0)+1;save();exam()}}
let xt;
function exam(){const X=S.exam,ks=Object.keys(SEC),fin=X.id==='FINAL';clearInterval(xt);
 const o=over('exam',`<div class="eh"><div class="row sp"><div class="g"><b class="en" data-sn></b><br><span style="font-size:14px;color:#c3d7dc" data-sc></span></div><span class="tm" data-tm role="timer"></span></div></div><div class="lb"></div><div class="foot"></div>`,async()=>{if(await ask('تنسحب من الاختبار؟','تُحسب هذه المحاولة ولا تُحفظ إجاباتها.','انسحاب','أكمل الاختبار')){clearInterval(xt);S.exam=null;save();closeOver()}});
 const B=$('.lb',o),F=$('.foot',o),tm=$('[data-tm]',o);
 const tick=()=>{const r=Math.max(0,X.end-Date.now()),m=r/6e4|0,s=(r%6e4)/1e3|0;tm.textContent=m+':'+String(s).padStart(2,'0');tm.classList.toggle('low',r<3e5);if(!r){clearInterval(xt);toast('انتهى الوقت، وسُلّمت إجاباتك');finish()}};xt=setInterval(tick,500);
 // في الاستماع والقراءة تظهر أسئلة المقطع كلها معًا كما في الاختبارات الرسمية
 const idx=()=>{const Q=X.q[ks[X.s]],p=Q[X.i].p;return p==null?[X.i]:range(Q.length).filter(i=>Q[i].p===p)};
 const draw=()=>{const k=ks[X.s],Q=X.q[k],it=Q[X.i],G=idx(),last=G[G.length-1]===Q.length-1,isF=G[0]===0;stop();
  $('[data-sn]',o).textContent=`Section ${X.s+1} of 4: ${SEC[k][0]}`;$('[data-sc]',o).textContent=G.length>1?`الأسئلة ${G[0]+1} إلى ${G[G.length-1]+1} من ${Q.length}`:`السؤال ${X.i+1} من ${Q.length}`;
  let h='';if(k==='L'){const id=fin?'f'+it.p:'x'+X.id,p=fin?FINAL.L[it.p]:EXAMS[X.id].L,left=(fin?1:2)-(X.pl[id]||0);h=`<div class="stack" style="gap:8px"><b class="en" style="text-align:left">${esc(p.t)}</b><button class="ply" data-rec="${id}" ${left<1?'disabled':''}><span class="ic">${IC.play}</span><span><b data-rl>${left<1?'انتهت مرات الاستماع':'تشغيل التسجيل'}</b><br><span class="mut" data-rs>${left<1?'أجب مما سمعته':left===1?'بقيت مرة واحدة':'بقيت مرتان'}</span></span></button></div>`}
  if(k==='R'){const p=fin?FINAL.R[it.p]:EXAMS[X.id].R;h=`<div class="txt"><h3>${esc(p.t)}</h3>${p.p.map(t=>`<p>${esc(t)}</p>`).join('')}</div>`}
  if(k==='R')h+='<p class="mut">True: يوافق النص. False: يناقضه. Not Given: لم يذكره النص.</p>';
  B.innerHTML=`<div class="stack" style="gap:20px"><div data-pre class="stack">${h}</div><div data-q></div></div>`;
  const grp=idx();$('[data-q]',B).className='stack';$('[data-q]',B).style.gap='34px';grp.forEach(i=>{const w=el(`<div data-qi="${i}" style="scroll-margin-top:90px">${grp.length>1?`<b style="color:var(--lv);font-size:18px;display:block;direction:ltr;text-align:left">${i+1}</b>`:''}</div>`);w.append(qView(Q[i],X.a[k][i],v=>{X.a[k][i]=v;if(grp.length>1)X.i=i;save();pal()}));$('[data-q]',B).append(w)});
  F.innerHTML=`<div><div class="pal" data-pal></div><div class="row"><button class="ic" data-f aria-label="علّم السؤال للرجوع إليه" style="background:#fff">${IC.flag}</button><button class="btn gh" data-b ${isF?'disabled':''}>السابق</button><button class="btn g" data-n>${!last?'التالي':X.s<3?'إنهاء القسم':'تسليم الاختبار'}</button></div></div>`;pal();
  $('[data-b]',F).onclick=()=>{X.i=G[0]-1;X.i=idx()[0];mv()};$('[data-f]',F).onclick=()=>{const f=k+X.i;X.fl[f]?delete X.fl[f]:X.fl[f]=1;save();pal()};
  $('[data-n]',F).onclick=async()=>{if(!last){X.i=G[G.length-1]+1;mv();return}const e=Q.filter((q,i)=>!answered(q,X.a[k][i])).length;if(await ask(X.s<3?'تنهي هذا القسم؟':'تسلّم الاختبار؟',(e?`بقي ${e} من الأسئلة بلا إجابة. `:'')+(X.s<3?'لن تستطيع الرجوع إليه.':'ستظهر نتيجتك مباشرة.'),X.s<3?'القسم التالي':'تسليم')){if(X.s<3){X.s++;X.i=0;mv()}else finish()}};
  const rb=$('[data-rec]',B);if(rb)rb.onclick=async()=>{const id=rb.dataset.rec;if(rb.on||(X.pl[id]||0)>=(fin?1:2))return;rb.on=1;$('.ic',rb).innerHTML=IC.ear;$('[data-rl]',rb).textContent='التسجيل يعمل';$('[data-rs]',rb).textContent='أجب وأنت تستمع';
   const n=TIMES[id].length;let began=0;const r=await say(id,0,n-1,()=>{if(!began){began=1;X.pl[id]=(X.pl[id]||0)+1;save()}});if($('.over')!==o)return;if(r===null&&!began){draw();return}const L=(fin?1:2)-X.pl[id];rb.on=0;rb.disabled=L<1;$('.ic',rb).innerHTML=IC.play;$('[data-rl]',rb).textContent=L<1?'انتهت مرات الاستماع':'تشغيل التسجيل';$('[data-rs]',rb).textContent=L<1?'راجع إجاباتك ثم تابع':'بقيت مرة واحدة'}};
 const mv=j=>{save();const k=ks[X.s];if(j!=null){const old=idx();X.i=j;if(old.length>1&&old.includes(j)){pal();$(`[data-qi="${j}"]`,B).scrollIntoView({block:'start',behavior:'smooth'});return}if(X.q[k][j].p!=null)X.i=j}draw();o.scrollTop=0};
 const pal=()=>{const k=ks[X.s],p=$('[data-pal]',F);p.innerHTML=X.q[k].map((q,i)=>`<button data-j="${i}" aria-label="السؤال ${i+1}" class="${i===X.i?'c':answered(q,X.a[k][i])?'a':''} ${X.fl[k+i]?'fl':''}">${i+1}</button>`).join('');$('[data-f]',F).style.boxShadow=X.fl[k+X.i]?'inset 0 0 0 3px #e2723f':'';p.onclick=e=>{const b=e.target.closest('[data-j]');if(b)mv(+b.dataset.j)};const c=$('.c',p);if(c)p.scrollLeft+=c.getBoundingClientRect().left-p.getBoundingClientRect().left-p.clientWidth/2+22};
 // لا انتقال إلى مقطع آخر أثناء عمل التسجيل، حتى لا تضيع مرة الاستماع
 F.addEventListener('click',e=>{if(now&&ks[X.s]==='L'&&(e.target.closest('[data-b],[data-n]')||e.target.closest('[data-j]')&&!idx().includes(+e.target.closest('[data-j]').dataset.j))){e.stopPropagation();e.preventDefault();toast('انتظر حتى ينتهي التسجيل، ثم انتقل')}},true);
 const finish=()=>{clearInterval(xt);stop();$('#dlg')?.remove();result(X)};
 o.finish=finish;tick();if(S.exam&&X.end>Date.now())draw()}
document.addEventListener('visibilitychange',()=>{const X=S.exam,o=$('.over.exam');if(!X||!o?.finish)return;if(document.hidden){X.out++;save()}else if(X.out>=3){toast('غادرت الشاشة ثلاث مرات، فسُلّم الاختبار');o.finish()}else toast(`سُجّلت مغادرة للشاشة (${X.out} من 3)`)});
function scoreExam(X){const r={},w=[];for(const k in X.q){let c=0;X.q[k].forEach((o,i)=>{const ok=grade(o,X.a[k][i]);if(ok)c++;else w.push([k,o])});r[k]=Math.round(c/X.q[k].length*100)}r.all=Math.round((r.L+r.R+r.U+r.W)/4);return{r,w}}
const finalLv=s=>s>=85?'C1':s>=70?'B2':s>=50?'B1':null;
function result(X){const {r,w}=scoreExam(X),fin=X.id==='FINAL',lv=fin?finalLv(r.all):X.id,ok=fin?!!lv:r.all>=70&&Math.min(r.L,r.R,r.U,r.W)>=50;let c=null;
 S.exam=null;if(ok){c={k:fin?'F':'L',lv,s:r.all,r,d:day(),n:S.name,t:S.tries[X.id]||1,out:X.out,min:Math.max(1,Math.round((Math.min(Date.now(),X.end)-X.t0)/6e4)),demo:X.demo};c.id=certId(c);if(!X.demo){S.certs.unshift(c);if(!fin){S.pass[X.id]=Math.max(S.pass[X.id]||0,r.all);const i=LEVELS.findIndex(L=>L.id===X.id);S.open=Math.max(S.open,Math.min(4,i+1))}else S.best=Math.max(S.best,r.all)}}
 if(!X.demo)gain(ok?100:20);else save();
 const weak=Object.keys(SEC).sort((a,b)=>r[a]-r[b])[0],TIP={L:'أعد سماع حلقات القصة دون النظر إلى النص، ثم افتحه لتتحقق.',R:'اقرأ السؤال أولًا، ثم ابحث في النص عن الجملة التي تجيب عنه بعينها.',U:'راجع بطاقات القواعد في المكتبة، ثم تمارين الأخطاء في التدريب.',W:'أكثر من تمارين بناء الجملة والترقيم، وراجع صفحة علامات الترقيم.'};
 const o=over('exam',`<div class="eh"><div class="row sp"><b>نتيجتك</b><button class="ic" data-x aria-label="إغلاق">${IC.x}</button></div></div><div class="lb"><div class="stack" style="gap:22px"><div><span class="big">${r.all}</span><span style="font-size:22px"> من 100</span></div><h1 style="font-size:26px">${ok?(fin?`أثبتّ مستوى تقديريًا ${E(lv)}`:`اجتزت المستوى ${E(lv)}`):fin?'لم تبلغ حد الشهادة بعد':'لم تعبر هذه المرة'}</h1><div class="stack">${Object.keys(SEC).map(k=>`<div class="sec"><div class="row sp"><b>${SEC[k][1]}</b><b class="en">${r[k]}</b></div>${bar(r[k]/100,r[k]<50?'#d4573a':'#0b6a78').replace('class="bar"','class="bar" data-b')}</div>`).join('')}</div>${r.all<100?`<div class="txt" style="font-family:var(--ui);direction:rtl;text-align:right;font-size:16px"><b>أين تركز: ${SEC[weak][1]}</b><p>${TIP[weak]}</p></div>`:''}${fin&&lv&&lv!=='B1'?`<p class="mut">للمقارنة فقط: تذكر جهة IELTS أن B2 يقابل درجات 5.5 إلى 6.5 لديها، وC1 يقابل 7 إلى 8. نتيجتك هنا ليست درجة IELTS.</p>`:''}${ok?'<div data-c></div><button class="btn w" data-pdf>حفظ الشهادة PDF</button>':''}${ok&&!fin&&w.length?`<details><summary>راجع أخطاءك (${w.length})</summary>${w.map(([k,x])=>`<div class="li"><div class="g"><span class="mut">${SEC[k][1]}</span><p dir="auto">${esc(x.q[0]==='p'?ptok(x.q[1]).map(t=>t.w).join(' '):x.q[1])}</p><b class="en">${esc(right(x.q))}</b></div></div>`).join('')}</details>`:''}${!ok?`<p>لا نعرض الإجابات عند عدم الاجتياز حتى تبقى المحاولة القادمة قياسًا صادقًا.</p><button class="btn w" data-re>محاولة جديدة</button>`:''}<button class="btn gh w" data-h>العودة إلى الرحلة</button></div></div>`);
 $$('[data-b]',o).forEach(b=>b.style.background='#dfe7ea');$('[data-x]',o).onclick=$('[data-h]',o).onclick=()=>closeOver();if(c){drawCert(c).then(cv=>{cv.className='cert';$('[data-c]',o)?.append(cv)});$('[data-pdf]',o).onclick=()=>certOut(c,'pdf')}const re=$('[data-re]',o);if(re)re.onclick=()=>examIntro(X.id);beep(ok)}

/* ---------- الشهادة ---------- */
function h32(s){let a=0x811c9dc5,b=0x9e3779b9;for(let i=0;i<s.length;i++){a=Math.imul(a^s.charCodeAt(i),16777619);b=Math.imul(b^a,2246822519)^(b>>>13)}a^=b>>>11;return((a>>>0).toString(36)+(b>>>0).toString(36)).toUpperCase().slice(0,8).padEnd(8,'0')}
const nn=s=>s.trim().toUpperCase().replace(/\s+/g,' ');
const certId=c=>{const h=`${c.k}${c.lv}-${c.d.slice(2).replace(/-/g,'')}-${String(c.s).padStart(3,'0')}${Math.min(99,c.t).toString().padStart(2,'0')}`;return`QM-${h}-${h32('qimma|'+nn(c.n)+'|'+h+'|Wail Elzain')}`};
function verify(id,name){const m=id.trim().toUpperCase().match(/^QM-([LF])([ABC][12])-(\d{6})-(\d{3})(\d{2})-([0-9A-Z]{8})$/);if(!m)return null;const h=`${m[1]}${m[2]}-${m[3]}-${m[4]}${m[5]}`;return h32('qimma|'+nn(name)+'|'+h+'|Wail Elzain')===m[6]?{k:m[1],lv:m[2],s:+m[4],t:+m[5],d:'20'+m[3].slice(0,2)+'-'+m[3].slice(2,4)+'-'+m[3].slice(4)}:null}
// يُكتب هنا رابط التطبيق بعد رفعه، ليعمل رمز QR في الشهادات الصادرة من أي نسخة
const SITE='https://walzainn-creator.github.io/qimma/';
const certUrl=c=>{const u=SITE||APPURL();return u?`${u}?c=${c.id}&n=${encodeURIComponent(nn(c.n))}`:`Qimma English\n${c.id}\n${nn(c.n)}`};
const CAN={A1:'Can introduce themselves, describe daily routines and ask simple questions.',A2:'Can describe past events, compare things and talk about plans.',B1:'Can tell stories, explain opinions and deal with everyday situations.',B2:'Can discuss complex topics and write clear, connected texts.',C1:'Can use English flexibly and precisely for academic and professional purposes.'};
async function drawCert(c){try{await Promise.all(['700 60px "Aref Ruqaa"','400 60px "Mrs Saint Delafield"','600 40px "Source Serif 4 Variable"','600 30px "Alexandria Variable"'].map(f=>document.fonts.load(f,f.includes('Ruqaa')?'قمة':'Aق')))}catch{}
 const W=2000,H=1414,cv=document.createElement('canvas');cv.width=W;cv.height=H;const g=cv.getContext('2d'),T='#0b3946',C='#d9583a',G='#5b6f78',ser='"Source Serif 4 Variable",Georgia,serif',ui='"Alexandria Variable",Tahoma,sans-serif';
 g.fillStyle='#fff';g.fillRect(0,0,W,H);
 // شبكة أمنية دقيقة في الخلفية
 g.lineWidth=1.1;for(let k=0;k<34;k++){g.strokeStyle=k%2?'rgba(11,106,120,.085)':'rgba(217,88,58,.07)';g.beginPath();for(let x=60;x<=W-60;x+=8){const y=360+k*28+Math.sin(x/155+k*.34)*52+Math.sin(x/61-k*.2)*13;x===60?g.moveTo(x,y):g.lineTo(x,y)}g.stroke()}
 g.strokeStyle=T;g.lineWidth=9;g.strokeRect(38,38,W-76,H-76);g.lineWidth=2;g.strokeRect(56,56,W-112,H-112);
 // الترويسة
 const gr=g.createLinearGradient(0,60,0,300);gr.addColorStop(0,'#07222b');gr.addColorStop(1,'#14586a');g.fillStyle=gr;g.fillRect(60,60,W-120,232);
 const ridge=(pts,f)=>{g.fillStyle=f;g.beginPath();g.moveTo(60,292);pts.forEach(p=>g.lineTo(p[0],p[1]));g.lineTo(W-60,292);g.fill()};
 g.fillStyle='#ffc873';g.beginPath();g.arc(1000,212,64,0,7);g.fill();ridge([[60,262],[330,236],[560,268],[820,214],[1000,168],[1170,226],[1420,262],[1690,232],[1940,266]],'#0f4654');ridge([[60,282],[420,268],[760,282],[1010,246],[1290,284],[1620,266],[1940,284]],'#0a333f');
 g.textBaseline='alphabetic';g.fillStyle='#fff';g.textAlign='left';g.font='650 58px '+ser;g.fillText('QIMMA ENGLISH',120,158);g.font='400 25px '+ui;g.fillStyle='#cfe3e3';g.fillText('Learning and Assessment Programme',122,204);
 g.direction='rtl';g.textAlign='right';g.fillStyle='#fff';g.font='700 78px "Aref Ruqaa",'+ui;g.fillText('قمّة',W-120,164);g.font='400 26px '+ui;g.fillStyle='#cfe3e3';g.fillText('برنامج تعلّم الإنجليزية وقياسها',W-120,212);g.direction='ltr';
 const F=c.k==='F';g.textAlign='center';g.fillStyle=T;g.font='600 70px '+ser;g.fillText(F?'Certificate of English Proficiency':'Certificate of Level Completion',W/2,398);
 g.direction='rtl';g.font='700 42px "Aref Ruqaa",'+ui;g.fillStyle=C;g.fillText(F?'شهادة كفاءة في اللغة الإنجليزية':'شهادة اجتياز مستوى في اللغة الإنجليزية',W/2,462);g.direction='ltr';
 g.fillStyle=G;g.font='400 29px '+ser;g.fillText('This is to certify that',W/2,530);
 let fs=94;do{g.font=`600 ${fs}px ${ser}`;fs-=4}while(g.measureText(c.n).width>1300&&fs>36);g.fillStyle='#10212b';g.fillText(c.n,W/2,634);g.strokeStyle=C;g.lineWidth=3;g.beginPath();g.moveTo(W/2-330,662);g.lineTo(W/2+330,662);g.stroke();
 g.fillStyle=G;g.font='400 30px '+ser;g.fillText(F?'has completed the timed Qimma Proficiency Test with the results shown below.':`has passed the timed Qimma Level Test ${c.lv} with the results shown below.`,W/2,718);
 // المستوى والدرجات
 const bx=190,by=776;g.fillStyle=T;g.beginPath();g.roundRect?g.roundRect(bx,by,360,262,20):g.rect(bx,by,360,262);g.fill();g.fillStyle='#fff';g.font='700 132px '+ui;g.fillText(c.lv,bx+180,by+158);g.font='400 25px '+ui;g.fillStyle='#cfe3e3';g.fillText(F?'Indicative CEFR level':'Qimma level',bx+180,by+212);
 const S4=[['Listening',c.r.L],['Reading',c.r.R],['Use of English',c.r.U],['Writing Accuracy',c.r.W]];S4.forEach(([n,v],i)=>{const y=by+38+i*62;g.textAlign='left';g.fillStyle='#10212b';g.font='400 30px '+ser;g.fillText(n,620,y);g.fillStyle='#dfe9eb';g.fillRect(900,y-20,560,18);g.fillStyle='#0b6a78';g.fillRect(900,y-20,560*v/100,18);g.textAlign='right';g.fillStyle='#10212b';g.font='600 32px '+ui;g.fillText(v,1550,y)});
 g.textAlign='center';g.fillStyle=C;g.font='700 104px '+ui;g.fillText(c.s,1700,by+134);g.fillStyle=G;g.font='400 26px '+ui;g.fillText('Overall / 100',1700,by+186);
 g.font='italic 400 27px '+ser;g.fillStyle='#10212b';g.fillText(CAN[c.lv],W/2,1082);
 // سلّم المستويات
 const sc=['A1','A2','B1','B2','C1'];sc.forEach((l,i)=>{const on=l===c.lv,x=W/2-300+i*122;g.fillStyle=on?C:'#e6eef0';g.fillRect(x,1104,112,34);g.fillStyle=on?'#fff':G;g.font=(on?'700':'500')+' 22px '+ui;g.fillText(l,x+56,1129)});
 // التذييل: رمز التحقق، البيانات، الختم، التوقيع
 try{const q=qrcode(0,'M');q.addData(certUrl(c));q.make();const n=q.getModuleCount(),z=Math.floor(175/n),sz=z*n;g.fillStyle='#fff';g.fillRect(112,1160,sz+16,sz+16);g.fillStyle=T;for(let y=0;y<n;y++)for(let x=0;x<n;x++)if(q.isDark(y,x))g.fillRect(120+x*z,1168+y*z,z,z)}catch{}
 g.textAlign='left';const f=(x,y,a,b)=>{g.fillStyle=G;g.font='400 20px '+ui;g.fillText(a,x,y);g.fillStyle='#10212b';g.font='600 25px '+ui;g.fillText(b,x,y+34)};const [y,m,d]=c.d.split('-');
 f(310,1192,'Certificate number',c.id);f(310,1272,'Date of test',`${+d} ${['January','February','March','April','May','June','July','August','September','October','November','December'][m-1]} ${y}`);f(605,1272,'Test',F?`55 questions, ${c.min} min`:`25 questions, ${c.min} min`);f(905,1272,'Attempt',String(c.t));
 // الختم البارز
 g.save();g.translate(1190,1234);g.scale(.94,.94);g.fillStyle='#b8432a';[[-1,.28],[1,-.28]].forEach(([k,r])=>{g.save();g.rotate(r);g.beginPath();g.moveTo(k*8-24,40);g.lineTo(k*8+24,40);g.lineTo(k*8+24,122);g.lineTo(k*8,104);g.lineTo(k*8-24,122);g.fill();g.restore()});
 const md=g.createLinearGradient(-80,-80,80,80);md.addColorStop(0,'#ffe6b0');md.addColorStop(.45,'#e9a84a');md.addColorStop(.55,'#ffd98f');md.addColorStop(1,'#b87524');g.fillStyle=md;g.beginPath();for(let a=0;a<=360;a+=1.5){const q=a*Math.PI/180,r=84+Math.sin(q*36)*4;g[a?'lineTo':'moveTo'](Math.cos(q)*r,Math.sin(q)*r)}g.fill();g.fillStyle=T;g.beginPath();g.arc(0,0,69,0,7);g.fill();g.strokeStyle='#ffd98f';g.lineWidth=2;g.beginPath();g.arc(0,0,43,0,7);g.stroke();
 g.fillStyle='#fff';g.font='600 14.5px '+ui;g.textAlign='center';const ct='QIMMA ENGLISH · ASSESSED RESULT · ';[...ct].forEach((h,i)=>{g.save();g.rotate(i/ct.length*Math.PI*2);g.fillText(h,0,-51);g.restore()});
 g.fillStyle='#ffd98f';g.beginPath();g.moveTo(-30,20);g.lineTo(-6,-22);g.lineTo(6,-3);g.lineTo(13,-14);g.lineTo(32,20);g.fill();g.restore();
 g.textAlign='center';g.fillStyle='#10212b';g.font='400 96px "Mrs Saint Delafield",cursive';g.fillText('Wail Elzain',1610,1212);g.strokeStyle='#9fb0b7';g.lineWidth=2;g.beginPath();g.moveTo(1390,1256);g.lineTo(1830,1256);g.stroke();g.fillStyle='#10212b';g.font='600 23px '+ui;g.fillText('Wail Elzain',1610,1290);g.fillStyle=G;g.font='400 19px '+ui;g.fillText('Programme Designer',1610,1317);
 if(c.demo){g.save();g.translate(W/2,H/2+60);g.rotate(-.42);g.fillStyle='rgba(217,88,58,.24)';g.font='700 330px '+ui;g.fillText('SAMPLE',0,100);g.restore()}
 return cv}
const blobOf=(cv,t,q)=>new Promise(r=>cv.toBlob(r,t,q));
async function toPdf(cv){const j=new Uint8Array(await(await blobOf(cv,'image/jpeg',.93)).arrayBuffer()),enc=new TextEncoder(),P=[],off=[];let n=0;const w=x=>{const b=typeof x==='string'?enc.encode(x):x;P.push(b);n+=b.length},ob=(i,x)=>{off[i]=n;w(i+' 0 obj\n');w(x)};w('%PDF-1.4\n');ob(1,'<</Type/Catalog/Pages 2 0 R>>\nendobj\n');ob(2,'<</Type/Pages/Kids[3 0 R]/Count 1>>\nendobj\n');ob(3,'<</Type/Page/Parent 2 0 R/MediaBox[0 0 842 595]/Resources<</XObject<</I 4 0 R>>>>/Contents 5 0 R>>\nendobj\n');ob(4,`<</Type/XObject/Subtype/Image/Width ${cv.width}/Height ${cv.height}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${j.length}>>\nstream\n`);w(j);w('\nendstream\nendobj\n');const s='q 842 0 0 595 0 0 cm /I Do Q';ob(5,`<</Length ${s.length}>>\nstream\n${s}\nendstream\nendobj\n`);const x=n;w('xref\n0 6\n0000000000 65535 f \n'+[1,2,3,4,5].map(i=>String(off[i]).padStart(10,'0')+' 00000 n \n').join('')+`trailer\n<</Size 6/Root 1 0 R>>\nstartxref\n${x}\n%%EOF`);return new Blob(P,{type:'application/pdf'})}
async function saveFile(name,blob,share){try{if(window.claude?.use){const d=await Promise.race([claude.use('downloads'),new Promise(r=>setTimeout(()=>r(null),4000))]);if(d){await d.save({filename:name,data:blob});return}}}catch(e){toast('لم يُحفظ الملف');return}
 const f=new File([blob],name,{type:blob.type});if(share&&navigator.canShare?.({files:[f]})){try{await navigator.share({files:[f]});return}catch(e){if(e.name==='AbortError')return}}
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),2e4);toast('حُفظ الملف في التنزيلات')}
async function certOut(c,t,share){const cv=await drawCert(c),b=t==='pdf'?await toPdf(cv):await blobOf(cv,'image/png');saveFile(`Qimma-${c.lv}-${c.d}.${t}`,b,share)}
function certView(c){const o=over('',`<div class="lh"><button class="ic" data-x aria-label="إغلاق">${IC.x}</button><b class="g">شهادتك</b></div><div class="lb stack"><div data-c></div><button class="btn w" data-p>${IC.down} حفظ PDF</button><button class="btn gh w" data-s>${IC.share} إرسالها صورة عبر الواتساب</button><p class="mut">${c.demo?'هذا نموذج للشكل فقط.':`المحاولة ${c.t}، استغرقت ${c.min} دقيقة، ومغادرات الشاشة ${c.out}.`}</p></div>`);$('[data-x]',o).onclick=()=>closeOver();drawCert(c).then(v=>{v.className='cert';$('[data-c]',o).append(v)});$('[data-p]',o).onclick=()=>certOut(c,'pdf');$('[data-s]',o).onclick=()=>certOut(c,'png',true)}

/* ---------- الصفحة الرئيسية ---------- */
let tab='map';
const TABS=[['map','الرحلة','map'],['gym','التدريب','gym'],['lib','المكتبة','book'],['me','شهاداتي','cert']];
const PATH='M34 268 C86 262 96 246 128 238 S196 236 214 212 S168 186 186 162 S246 148 240 122 S196 104 208 62';
const CAMP=[.02,.27,.5,.72,.99];
function hero(){const p=prog(),h=Math.round(214-p*150),cur=Math.min(4,S.open),L=LEVELS[cur];
 return`<section class="hero" aria-label="خريطة الرحلة"><svg viewBox="0 0 400 330" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><defs><linearGradient id="sk" x2="0" y2="1"><stop stop-color="${p>.55?'#2f7f94':'#0a2e40'}"/><stop offset=".55" stop-color="${p>.55?'#8fc4be':'#2b6470'}"/><stop offset="1" stop-color="#f2a27c"/></linearGradient><radialGradient id="sn"><stop stop-color="#fff3d2"/><stop offset=".32" stop-color="#ffc873"/><stop offset="1" stop-color="#ffc87300"/></radialGradient><linearGradient id="m1" x2="1" y2=".6"><stop stop-color="#2c7381"/><stop offset="1" stop-color="#134350"/></linearGradient><linearGradient id="se" x2="0" y2="1"><stop stop-color="#2f8f93"/><stop offset="1" stop-color="#0b3a47"/></linearGradient></defs>
 <rect width="400" height="330" fill="url(#sk)"/>${p<.5?range(26).map(i=>`<circle cx="${(i*71)%400}" cy="${(i*37)%112}" r="${.6+i%3*.35}" fill="#fff" opacity="${.35+i%4*.15}"/>`).join(''):''}
 <circle cx="312" cy="${h}" r="82" fill="url(#sn)"/>
 <path d="M0 226 50 176 92 206 140 158 190 210 260 170 318 206 362 160 400 190V330H0Z" fill="#4f8d92" opacity=".55"/>
 <g class="cloud" fill="#fff" opacity=".3"><path d="M18 104q8-15 24-10 9-13 25-5 17-3 20 12 11 1 12 9H12q-2-5 6-6Z"/></g>
 <path d="M52 330 118 214 150 226 184 118 208 58 236 108 268 128 300 206 336 222 400 330Z" fill="url(#m1)"/><path d="M208 58 236 108 268 128 300 206 336 222 400 330H232L214 236 230 178 204 128Z" fill="#0c3642" opacity=".62"/><path d="M208 58 192 97 203 91 209 105 219 92 230 98Z" fill="#eef6f5"/>
 <g class="cloud b" fill="#fff" opacity=".42"><path d="M250 156q7-12 20-8 8-11 22-4 14-3 17 10 10 1 10 8H246q-2-5 4-6Z"/></g>
 <path d="M0 266Q60 254 120 268T260 280 400 270V330H0Z" fill="url(#se)"/><path d="M130 278q18-4 36 0M20 300q22-5 44 0M250 296q22-5 44 0M330 286q15-4 30 0" stroke="#bfe9e2" stroke-width="1.400" fill="none" opacity=".6"/>
 <g class="dhow"><path d="M44 290h52q-5 13-15 13H58q-10-3-14-13Z" fill="#3a1f18"/><path d="M69 290V246l25 38Z" fill="#fbeee0"/><path d="M69 290V246" stroke="#3a1f18" stroke-width="2"/></g>
 <path d="${PATH}" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="2.500" stroke-dasharray="2 6" stroke-linecap="round"/><path id="pth" d="${PATH}" fill="none" stroke="#ffd98f" stroke-width="3.400" stroke-linecap="round"/><g id="camps"></g></svg>
 <div class="cap gl"><div class="row sp"><b>${p>=1?'بلغت القمة':'أنت الآن في '+L.name}</b><span class="en" style="font-weight:700">${Math.round(p*100)}%</span></div><p class="mut" style="margin:2px 0 9px">${esc(L.desc)}</p>${bar(p,'#ffc873')}</div></section>`}
function heroFx(){const P=$('#pth');if(!P)return;const n=P.getTotalLength(),p=prog();P.style.strokeDasharray=n;P.style.strokeDashoffset=n*(1-Math.max(.02,p));const q=P.getPointAtLength(n*Math.max(.02,p));$('#camps').innerHTML=CAMP.map((c,i)=>{const t=P.getPointAtLength(n*c);return`<circle cx="${t.x}" cy="${t.y}" r="5" fill="${i<=S.open?COL[i]:'#3b6872'}" stroke="#06202a" stroke-width="1.500"/>`}).join('')+`<g transform="translate(${q.x} ${q.y})"><circle class="glow" r="11" fill="#ffd98f" opacity=".55"/><circle r="5.500" fill="#fff8e6" stroke="#d9583a" stroke-width="2"/></g>`}
const nextJ=l=>{const j=range(5).findIndex(j=>!S.done[l+'-'+j]);return j};
function stageH(l){const L=LEVELS[l],op=S.demo||l<=S.open,ps=S.pass[L.id],cur=l===S.open&&!ps,nx=nextJ(l),n=nDone(l);
 return`<section class="gl blur stage pad ${op?'':'lock'}" id="st${l}" style="--lv:${COL[l]}"><details ${cur?'open':''}><summary style="list-style:none;display:block"><div class="row sp"><div class="g"><h2 style="font-size:24px">${L.name}</h2><p class="mut">${esc(L.desc)}</p></div><span class="code">${L.id}</span></div><div class="row" style="margin-top:12px"><div class="g">${bar(ps?1:n/6,COL[l])}</div><span class="mut">${ps?`اجتزتها بدرجة ${ps}`:!op?'مغلقة':l<S.start&&!n?'تجاوزتها بالتحديد':`${n} من 5 دروس`}</span></div></summary>
 <div style="padding-top:10px">${L.lessons.map((x,j)=>{const d=S.done[l+'-'+j],can=S.demo||op&&(d||j<=(nx<0?5:nx)||l<S.open);return`<button class="les ${d?'done':''} ${cur&&j===nx?'now':''}" data-les="${l}-${j}" ${can?'':'disabled'}><span class="n">${d?IC.ok:can?j+1:IC.lock}</span><span class="g"><b>${esc(x.t)}</b><br><span class="mut">${esc(x.g.h)}</span></span>${d?starsH(d):''}</button>`}).join('')}
 <button class="btn w ${ps?'gh':''}" style="margin-top:12px;${ps?'':`background:${COL[l]};color:#07272f;box-shadow:none`}" data-ex="${L.id}" ${op?'':'disabled'}>${ps?'أعد اختبار المستوى لتحسين درجتك':'اختبار المستوى '+L.id}</button>${op&&!ps&&n<5?'<p class="mut" style="margin-top:8px">واثق من مستواك؟ يمكنك دخول الاختبار قبل إكمال الدروس.</p>':''}</div></details></section>`}
const VIEWS={
map(){const l=Math.min(4,S.open),j=nextJ(l),L=LEVELS[l],f=canExam('FINAL'),t=S.days[day()]||0;return`<div class="stack">${hero()}
 <div class="gl blur pad stack" style="gap:12px"><div class="row sp"><span class="mut">هدف اليوم</span><b>${Math.min(t,999)} من ${S.goal} نقطة</b></div>${bar(t/S.goal,'#ff8264')}<button class="btn w" ${j>=0?`data-les="${l}-${j}"`:S.pass[L.id]?'data-ex="FINAL"':`data-ex="${L.id}"`}>${IC.play} ${j>=0?`${S.done[l+'-0']||l?'أكمل':'ابدأ'}: ${esc(L.lessons[j].t)}`:S.pass[L.id]?'الاختبار النهائي الشامل':'اختبار المستوى '+L.id}</button></div>
 ${LEVELS.map((_,i)=>stageH(i)).join('')}
 <section class="gl blur stage pad ${f?'':'lock'}" style="--lv:#ffc873"><div class="stack"><div class="row sp"><h2 class="g" style="font-size:24px">الاختبار النهائي الشامل</h2><span class="ic" style="color:#ffc873">${IC.cert}</span></div><p>أربعة أقسام و55 سؤالًا في 60 دقيقة، وبعدها شهادة كفاءة بدرجتك الفعلية.</p><button class="btn w" data-ex="FINAL" ${f?'':'disabled'}>${f?'ادخل قاعة الاختبار':'يُفتح بعد اجتياز C1'}</button></div></section></div>`},
gym(){const due=Object.keys(S.box).filter(w=>S.box[w].d<=day()&&WM[w]).length,m=Object.keys(S.miss).length;const T=[['rev','redo','مراجعة الكلمات',due?`${due} كلمة حان موعدها`:'لا كلمات مستحقة اليوم','#6fe0cf'],['mis','pen','أخطائي',m?`${m} سؤالًا تعود إليه`:'لا أخطاء معلقة','#ff9a7c'],['spr','clock','سباق الدقيقة',S.sprint?`أفضل نتيجة ${S.sprint}`:'كم كلمة تعرف في 60 ثانية؟','#ffc873'],['dic','ear','إملاء واستماع','اسمع الجملة ثم ابنِها','#cfe3ff'],['spk','mic','تدريب النطق','اسمع، ثم أعد الجملة بصوتك','#a9dc76'],['mix','spark','تمرين مختلط','عشرة أسئلة من كل ما درسته','#ff9a7c']];
 return`<h1 class="ttl">التدريب</h1><div class="tiles">${T.map(t=>`<button class="gl blur tile" data-gym="${t[0]}" style="--lv:${t[4]}"><span class="ic">${IC[t[1]]}</span><span><b>${t[2]}</b><br><span class="mut">${t[3]}</span></span></button>`).join('')}</div><p class="mut" style="margin-top:16px;line-height:1.9">تعود الكلمة إليك بعد يوم، ثم يومين، ثم أربعة، وتتباعد كلما أصبت. هذا أثبت للحفظ من تكرارها في جلسة واحدة.</p>`},
lib(){const T=[['sounds','ear','الأصوات والنطق','من الحرف إلى الصوت','#6fe0cf'],['gram','book','كل القواعد','25 قاعدة بأمثلتها','#ffc873'],['tense','clock','الأزمنة','عشرة أزمنة في صفحة','#ff9a7c'],['verbs','table','الأفعال الشاذة',LIB.verbs.length+' فعلًا بنطقها','#cfe3ff'],['words','pen','قاموسي',WORDS.length+' كلمة مع البحث','#a9dc76'],['phr','chat','عبارات المواقف','مطار، عمل، طبيب…','#6fe0cf'],['punct','flag','علامات الترقيم','متى تستخدم كل علامة','#ffc873'],['story','map','القصة كاملة','بوصلة جبل شمس','#ff9a7c'],['tips','bulb','مهارات الاختبار','كيف ترفع درجتك','#cfe3ff']];return`<h1 class="ttl">المكتبة</h1><div class="tiles">${T.map(t=>`<button class="gl blur tile" data-lib="${t[0]}" style="--lv:${t[4]}"><span class="ic">${IC[t[1]]}</span><span><b>${t[2]}</b><br><span class="mut">${t[3]}</span></span></button>`).join('')}</div>`},
me(){const n=Object.keys(S.done).length,ws=Object.values(S.box).filter(b=>b.b>=3).length;return`<h1 class="ttl">شهاداتي</h1><div class="stack">${S.certs.length?S.certs.map((c,i)=>`<button class="gl blur pad row" style="text-align:start;width:100%" data-cert="${i}"><span class="ic" style="width:64px;height:64px;font-weight:700;font-size:23px;color:${c.k==='F'?'#ffc873':COL[LEVELS.findIndex(L=>L.id===c.lv)]}"><span class="en">${c.lv}</span></span><span class="g"><b>${c.k==='F'?'شهادة الكفاءة الشاملة':'شهادة اجتياز المستوى'}</b><br><span class="mut">${c.s} من 100 · <span class="en">${c.d}</span></span></span></button>`).join(''):`<div class="gl blur pad stack"><b style="font-size:19px">شهادتك الأولى تنتظر اجتياز اختبار ${LEVELS[Math.min(4,S.open)].id}</b><p>تُصدر الشهادة من إجاباتك أنت، بدرجات الأقسام الأربعة ورقم يمكن التحقق منه.</p><button class="btn gh w" data-act="sample">شاهد نموذج الشهادة</button></div>`}
 <div class="gl blur pad num"><div><b>${S.xp}</b><span class="mut">نقطة</span></div><div><b>${n}</b><span class="mut">درسًا</span></div><div><b>${ws}</b><span class="mut">كلمة ثابتة</span></div></div>
 <div class="gl blur pad stack"><h2 style="font-size:20px">التحقق من شهادة</h2><input id="vn" dir="ltr" placeholder="Name on certificate" aria-label="الاسم في الشهادة" autocomplete="off"><input id="vi" dir="ltr" placeholder="QM-…" aria-label="رقم الشهادة" autocomplete="off"><button class="btn gh w" data-act="verify">تحقق</button><p id="vr" role="status"></p></div>
 <div class="gl blur pad"><h2 style="font-size:20px">الإعدادات</h2>
 <div class="li"><span class="g">الاسم في الشهادة<br>${S.name?E(S.name):'<span class="mut">لم يُكتب بعد</span>'}</span><button class="btn gh" data-act="name">تعديل</button></div>
 <div class="li"><span class="g">هدف اليوم</span><button class="btn gh" data-act="goal">${S.goal} نقطة</button></div>
 <div class="li"><span class="g">أصوات الإجابة</span><button class="btn gh" data-act="snd" aria-pressed="${!!S.snd}">${S.snd?'مفعّلة':'متوقفة'}</button></div>
 <div class="li"><span class="g">وضع خفيف للهواتف القديمة</span><button class="btn gh" data-act="lite" aria-pressed="${!!S.lite}">${S.lite?'مفعّل':'متوقف'}</button></div>
 <div class="li"><span class="g">وضع المعاينة<br><span class="mut">يفتح كل المراحل، وشهاداته بختم SAMPLE</span></span><button class="btn gh" data-act="demo" aria-pressed="${!!S.demo}">${S.demo?'مفعّل':'متوقف'}</button></div>
 <div class="li"><span class="g">نسخة احتياطية من تقدمك</span><button class="btn gh" data-act="bak">حفظ</button><button class="btn gh" data-act="res">استرجاع</button></div>
 <div class="li"><span class="g">فحص التطبيق</span><button class="btn gh" data-act="chk">افحص</button></div>
 <div class="li"><span class="g">بدء الرحلة من جديد</span><button class="btn gh" data-act="wipe">مسح التقدم</button></div></div>
 ${APPURL()?`<a class="btn w" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent('قمّة: تطبيق يعلّمك الإنجليزية ويختبرك خطوة بخطوة\n'+APPURL())}">${IC.share} أرسل التطبيق عبر الواتساب</a>`:''}
 ${inst?`<button class="btn gh w" data-act="inst">${IC.down} تثبيت على الهاتف</button>`:''}
 <footer style="text-align:center;padding:18px 0"><p class="sig">Wail Elzain</p><p class="mut">تصميم وتطوير وائل الزين · <span class="en">${MAIL}</span><br>الإصدار <span class="en">${VER}</span>${mem?'<br>الحفظ متوقف في هذه النافذة. خذ نسخة احتياطية قبل الخروج.':''}</p></footer></div>`}};
const APPURL=()=>/^https:/.test(location.protocol)&&!/claude|anthropic/.test(location.hostname)?location.href.split(/[?#]/)[0]:'';
let inst=null;addEventListener('beforeinstallprompt',e=>{e.preventDefault();inst=e;if(tab==='me'&&!busy())render()});
function render(){document.body.classList.toggle('lite',!!S.lite);const m=$('#main'),st=streak();
 m.innerHTML=`<header class="top"><b class="g" style="font:700 42px/1.25 'Aref Ruqaa',var(--ui)">قمّة</b><span class="pill" title="أيام متتالية" style="color:${st?'#ff9a7c':'var(--mut)'}">${IC.fire}<span>${st} ${st>2&&st<11?'أيام':'يوم'}</span></span><span class="pill" style="color:var(--sun)">${IC.star}<span>${S.xp}</span></span></header>${VIEWS[tab]()}`;
 $('nav').innerHTML=TABS.map(t=>`<button data-tab="${t[0]}" class="${tab===t[0]?'on':''}" ${tab===t[0]?'aria-current="page"':''}>${IC[t[2]]}<span>${t[1]}</span></button>`).join('');heroFx()}
document.addEventListener('click',e=>{const b=e.target.closest('[data-tab],[data-les],[data-ex],[data-gym],[data-lib],[data-cert],[data-act]');if(!b||b.closest('.over'))return;const d=b.dataset;
 if(d.tab){tab=d.tab;render();scrollTo({top:0,behavior:'instant'})}
 else if(d.les){ac();lesson(...d.les.split('-').map(Number))}else if(d.ex)canExam(d.ex)?examIntro(d.ex):toast('أكمل المرحلة السابقة أولًا');
 else if(d.gym){ac();gym(d.gym)}else if(d.lib)lib(d.lib);else if(d.cert)certView(S.certs[+d.cert]);else ACT[d.act]?.()});
const ACT={sample:()=>{const c={k:'F',lv:'B2',s:78,r:{L:80,R:73,U:80,W:80},d:day(),n:S.name||'Your Name',t:1,out:0,min:52,demo:true};c.id=certId(c);certView(c)},
 verify(){const n=$('#vn').value,i=$('#vi').value,r=n&&i?verify(i,n):null,o=$('#vr');o.style.color=r?'var(--sea)':'#ffb39f';o.textContent=!n||!i?'اكتب الاسم والرقم كما في الشهادة.':r?`مطابقة: ${r.k==='F'?'شهادة الكفاءة الشاملة':'اجتياز المستوى'} ${r.lv}، الدرجة ${r.s} من 100، بتاريخ ${r.d}، المحاولة ${r.t}.`:'لا تطابق. الاسم أو الرقم مختلف عما صدر من التطبيق.'},
 name:()=>who(1),goal(){S.goal={20:40,40:70,70:100,100:20}[S.goal]||40;save();render()},snd(){S.snd=S.snd?0:1;save();render()},lite(){S.lite=S.lite?0:1;save();render()},demo(){S.demo=S.demo?0:1;save();render();toast(S.demo?'فُتحت كل المراحل للمعاينة':'عاد التطبيق إلى تقدمك الفعلي')},
 bak(){const t=JSON.stringify(S);saveFile('Qimma-backup-'+day()+'.json',new Blob([t],{type:'application/json'}),true)},
 res(){const i=el('<input type="file" accept=".json,application/json" hidden>');document.body.append(i);i.onchange=async()=>{try{const o=JSON.parse(await i.files[0].text());if(o.v!==1||typeof o.done!=='object')throw 0;if(await ask('تسترجع هذه النسخة؟',`فيها ${Object.keys(o.done).length} درسًا و${+o.xp||0} نقطة، وستحل محل تقدمك الحالي.`,'استرجاع')){S=fix(o);S.exam=null;save();render();toast('عاد تقدمك')}}catch{toast('هذا ليس ملف نسخة من تطبيق قمّة')}i.remove()};i.click()},
 async wipe(){if(await ask('تمسح تقدمك كله؟','ستُحذف الدروس والنقاط والشهادات من هذا الجهاز. خذ نسخة احتياطية أولًا إن أردت الرجوع إليها.','امسح')){S=blank();save();tab='map';render();who()}},
 async chk(){let bad=0,n=0;const t=o=>{n++;const q=o.q,k=q[0];const a=k==='m'?0:k==='f'?q[2]:k==='e'?q[1].split(' ').findIndex(w=>w.replace(/[.,?!;]/g,'')===q[2]):k==='b'?btok(q[2]).reduce((r,w)=>{r.push(o.o.findIndex((x,i)=>x===w&&!r.includes(i)));return r},[]):k==='t'?q[2][0]:{c:ptok(q[1]).map(x=>x.c),m:ptok(q[1]).map(x=>x.m)};if(!grade(o,a))bad++};LEVELS.forEach(L=>L.lessons.forEach(x=>x.q.forEach(q=>t(make(q)))));[...Object.values(EXAMS).flatMap(e=>[...e.L.q,...e.R.q,...e.U,...e.W]),...FINAL.L.concat(FINAL.R).flatMap(p=>p.q),...FINAL.U,...FINAL.W,...Object.values(PLACE).flat()].forEach(q=>t(make(q)));let au=0;try{await getBuf('l00');au=1}catch{}window.__chk=[n,bad,au];await ask('نتيجة الفحص',`الأسئلة: ${n}، ${bad?`وفيها ${bad} لا يُصحَّح كما ينبغي`:'وكلها تُصحَّح بشكل سليم'}.<br>الصوت: ${au?'يعمل':'غير متاح الآن'}.<br>الحفظ على الجهاز: ${mem?'متوقف في هذه النافذة':'يعمل'}.`,'حسنًا','');if('serviceWorker'in navigator&&/^http/.test(location.protocol))navigator.serviceWorker.getRegistration?.().then(r=>r?.update()).catch(()=>{})},
 async inst(){if(inst){inst.prompt();await inst.userChoice;inst=null;render()}}};

/* ---------- التدريب ---------- */
function session(title,items,after){if(!items.length){toast('لا أسئلة هنا الآن');return}const o=over('',`<div class="lh"><button class="ic" data-x aria-label="خروج">${IC.x}</button><div class="g" data-bar></div></div><div class="lb"></div><div class="foot"></div>`);$('[data-x]',o).onclick=()=>closeOver();
 runner($('.lb',o),items,{title,onBar:p=>$('[data-bar]',o).innerHTML=bar(p),onDone:(ok,t)=>{gain(ok*2);$('.lb',o).innerHTML=`<div class="stack" style="text-align:center;padding-top:14vh"><span class="big" style="color:var(--sun)">${ok}<span style="font-size:30px">/${t}</span></span><h1>${ok===t?'جلسة كاملة بلا خطأ':'تمرين جيد'}</h1><p>كسبت ${ok*2} نقطة.</p></div>`;$('.foot',o).innerHTML='<button class="btn w" data-h>تم</button>';$('[data-h]',o).onclick=()=>closeOver();after?.()}})}
const known=()=>{const k=WORDS.filter(w=>S.done[w.l+'-'+w.j]);return k.length>=6?k:WORDS.filter(w=>w.l===Math.min(4,S.open))};
const dicts=n=>{const mx=Math.min(4,S.open);return pick(range(mx+1).slice(-2).flatMap(l=>range(5).flatMap(j=>range(3).map(i=>qDict(l,j,i)))).filter(Boolean),n)};
function gym(k){
 if(k==='rev'){const w=Object.keys(S.box).filter(w=>S.box[w].d<=day()&&WM[w]).slice(0,15).map(w=>WM[w]);if(!w.length){toast(Object.keys(S.box).length?'لا كلمات مستحقة اليوم. عد غدًا.':'أكمل درسًا أولًا لتبدأ المراجعة');return}session('مراجعة الكلمات',shuf(w).map((x,i)=>i%2?qWord(x):qMean(x)))}
 if(k==='mis'){const it=pick(Object.keys(S.miss),12).map(x=>{const [l,j,n]=x.split('-');const q=LEVELS[l]?.lessons[j]?.q[n];return q&&make(q,{key:x})}).filter(Boolean);if(!it.length){toast('لا أخطاء معلقة');return}session('أسئلة أخطأت فيها',it)}
 if(k==='dic')session('إملاء واستماع',dicts(8));
 if(k==='mix'){const D=Object.keys(S.done);const src=(D.length?D:[Math.min(4,S.open)+'-0']).map(x=>x.split('-').map(Number));const q=src.flatMap(([l,j])=>LEVELS[l].lessons[j].q.slice(0,7).map((q,n)=>make(q,{key:`${l}-${j}-${n}`})));session('تمرين مختلط',shuf([...pick(q,7),...pick(known(),3).map(qMean)]))}
 if(k==='spr')sprint();if(k==='spk')speak()}
function sprint(){let n=0,left=60,ls,lock=0;const o=over('',`<div class="lh"><button class="ic" data-x aria-label="خروج">${IC.x}</button><b class="g">سباق الدقيقة</b><b class="en" data-t style="font-size:24px;color:var(--sun)">60</b></div><div class="lb"></div>`),B=$('.lb',o);const iv=setInterval(()=>{if(!o.isConnected){clearInterval(iv);return}left--;$('[data-t]',o).textContent=left;if(left<=0){clearInterval(iv);const rec=n>(S.sprint||0);if(rec)S.sprint=n;gain(n);B.innerHTML=`<div class="stack" style="text-align:center;padding-top:14vh"><span class="big" style="color:var(--sun)">${n}</span><h1>${rec?'رقم قياسي جديد':'كلمة صحيحة'}</h1><button class="btn w" data-r>مرة أخرى</button></div>`;$('[data-r]',B).onclick=sprint}},1000);$('[data-x]',o).onclick=()=>closeOver();
 const K=known();const nx=()=>{lock=0;let w;do w=K[Math.random()*K.length|0];while(w===ls);ls=w;const op=shuf([w.ar,...others(w,x=>x.ar)]);B.innerHTML=`<div class="stack" style="padding-top:7vh"><p class="en" style="font-size:46px;font-weight:700;text-align:center;line-height:1.3">${esc(w.en)}</p><div class="op">${op.map(a=>`<button class="ar" data-a="${esc(a)}">${esc(a)}</button>`).join('')}</div><p class="mut" style="text-align:center">${n} صحيحة</p></div>`;B.onclick=e=>{const b=e.target.closest('[data-a]');if(!b||lock||left<=0)return;lock=1;const ok=b.dataset.a===w.ar;b.classList.add(ok?'r':'x');if(!ok)$$('[data-a]',B).find(x=>x.dataset.a===w.ar).classList.add('r');beep(ok);if(ok)n++;setTimeout(()=>{if(left>0&&o.isConnected)nx()},ok?230:950)}};nx()}
function speak(){const pool=shuf([...range(Math.min(4,S.open)+1).flatMap(l=>range(5).flatMap(j=>range(3).map(n=>[LEVELS[l].lessons[j].g.ex[n],'l'+l+j,14+n]))),...PHR.map(p=>[p.s,'lib',p.i])]).slice(0,10);let i=0;const SR=window.SpeechRecognition||window.webkitSpeechRecognition;let sr=!!SR;
 const o=over('',`<div class="lh"><button class="ic" data-x aria-label="خروج">${IC.x}</button><div class="g" data-bar></div></div><div class="lb"></div><div class="foot"></div>`),B=$('.lb',o),F=$('.foot',o);let rec=null;$('[data-x]',o).onclick=()=>{try{rec?.abort()}catch{}closeOver()};
 const go=()=>{if(i>=pool.length){gain(10);closeOver();toast('أنهيت تدريب النطق وكسبت 10 نقاط');return}const [s,jb,ix]=pool[i];$('[data-bar]',o).innerHTML=bar(i/pool.length);
  B.innerHTML=`<div class="stack" style="padding-top:5vh"><p class="mut">اسمع الجملة، ثم أعدها بالإيقاع نفسه</p><p class="en" data-s style="font-size:30px;font-weight:600;line-height:1.55;text-align:left">${esc(s[0])}</p><p style="font-size:18px">${esc(s[1])}</p><button class="ply" data-p><span class="ic">${IC.play}</span><b>اسمع النطق</b></button><p data-r role="status" style="min-height:56px">${sr?'':'التعرف على الصوت غير متاح هنا. أعد الجملة بصوت مسموع مرتين، ثم تابع.'}</p></div>`;
  F.innerHTML=`<div class="row">${sr?`<button class="btn g" data-m>${IC.mic} تكلّم</button>`:''}<button class="btn gh ${sr?'':'g'}" data-n>التالي</button></div>`;$('[data-p]',B).onclick=()=>say(jb,ix);$('[data-n]',F).onclick=()=>{try{rec?.abort()}catch{}i++;go()};say(jb,ix);
  const m=$('[data-m]',F);if(m)m.onclick=()=>{stop();rec=new SR();rec.lang='en-US';rec.interimResults=false;rec.maxAlternatives=3;const R=$('[data-r]',B);R.textContent='تكلّم الآن…';m.disabled=true;
   rec.onresult=e=>{const W=x=>x.toLowerCase().replace(/[^a-z' ]/g,' ').split(/\s+/).filter(Boolean),t=W(s[0]);let best=null;for(const a of e.results[0]){const h=W(a.transcript),hit=t.map(w=>{const p=h.indexOf(w);if(p<0)return false;h.splice(p,1);return true}),c=hit.filter(Boolean).length;if(!best||c>best.c)best={hit,c}}let n=0;$('[data-s]',B).innerHTML=s[0].split(' ').map(w=>{const k=W(w).length;const ok=best.hit.slice(n,n+k).every(Boolean);n+=k;return`<span style="color:${ok?'#6fe0cf':'#ff9a7c'}">${esc(w)}</span>`}).join(' ');const p=Math.round(best.c/t.length*100);R.textContent=p>=90?`واضح تمامًا (${p}%)`:p>=60?`جيد (${p}%). أعد الكلمات البرتقالية.`:`التُقط ${p}% من الجملة. اسمعها مرة أخرى وأبطئ.`;beep(p>=60)};
   rec.onerror=e=>{if(/not-allowed|service|capture/.test(e.error)){sr=false;go()}else R.textContent='لم يصل صوتك. اقترب من الميكروفون وأعد.'};rec.onend=()=>{m.disabled=false};try{rec.start()}catch{sr=false;go()}}};go()}

/* ---------- المكتبة ---------- */
const LI={ph:LIB.sounds.length*2+LIB.silent.length};const PHR=Object.entries(LIB.phrases).flatMap(([c,a])=>a.map(s=>({c,s}))).map((p,n)=>({...p,i:LI.ph+n}));LI.v=LI.ph+PHR.length;
const spk=(j,i)=>`<button class="ic" data-say="${j}|${i}" aria-label="استمع">${IC.play}</button>`;
function lib(k){const T={sounds:'الأصوات والنطق',gram:'كل القواعد',tense:'الأزمنة',verbs:'الأفعال الشاذة',words:'قاموسي',phr:'عبارات المواقف',punct:'علامات الترقيم',story:'بوصلة جبل شمس',tips:'مهارات الاختبار'};
 const o=over('',`<div class="lh"><button class="ic" data-x aria-label="رجوع">${IC.x}</button><b class="g" style="font-size:20px">${T[k]}</b></div><div class="lb"></div>`),B=$('.lb',o);$('[data-x]',o).onclick=()=>closeOver();
 const li=(a,b,c='')=>`<div class="li"><div class="g">${a}<div class="mut">${b}</div></div>${c}</div>`;
 const srch=(ph,rows)=>{B.innerHTML=`<input id="sr" type="search" placeholder="${ph}" aria-label="بحث"><div data-l style="padding-top:8px"></div>`;const d=()=>{const q=$('#sr',B).value.trim().toLowerCase();const r=rows.filter(x=>x.k.includes(q));$('[data-l]',B).innerHTML=r.map(x=>x.h).join('')||'<p style="padding:20px 0">لا نتيجة لهذا البحث. جرّب جزءًا من الكلمة.</p>'};$('#sr',B).oninput=d;d()};
 ({sounds(){B.innerHTML=`<p class="mut">اضغط لتسمع الكلمتين. وانتبه خاصةً إلى الفرق بين P وB، وبين F وV، فهما أكثر ما يلتبس على العربي.</p>${LIB.sounds.map((s,i)=>li(`<span class="en"><b style="color:var(--lv);font-size:24px">${s[0]}</b>&nbsp; ${s[1]}, ${s[3]}</span>`,s[2],spk('lib',i*2+'|'+(i*2+1)))).join('')}<h2 style="padding:26px 0 6px;font-size:21px">كلمات فيها حرف لا يُنطق</h2>${LIB.silent.map((s,i)=>li(E(s),{know:'k',write:'w',hour:'h',listen:'t',walk:'l',island:'s',doubt:'b',castle:'t'}[s]+' صامت',spk('lib',LIB.sounds.length*2+i))).join('')}`},
 gram(){B.innerHTML=LEVELS.map((L,l)=>`<h2 class="row" style="padding:20px 0 4px;color:${COL[l]}"><span class="en">${L.id}</span></h2>`+L.lessons.map((x,j)=>`<details class="gl" style="padding:4px 16px;margin-bottom:9px"><summary>${esc(x.g.h)}</summary><p style="line-height:1.95">${esc(x.g.x)}</p>${x.g.ex.map((e,n)=>li(E(e[0]),esc(e[1]),spk(`l${l}${j}`,14+n))).join('')}</details>`).join('')).join('')},
 tense(){B.innerHTML=LIB.tenses.map(t=>li(`<span class="en">${t[1]}</span>`,`<b style="color:var(--ink)">${t[0]}</b>: ${t[2]}<br><span class="en" style="color:var(--sun);font-size:14px;font-weight:400">${t[3]}</span>`)).join('')},
 verbs(){srch('ابحث بالإنجليزية أو العربية',LIB.verbs.map((v,i)=>({k:v.join(' ').toLowerCase(),h:li(`<span class="en" style="font-size:17px">${v.slice(0,3).join(' · ')}</span>`,v[3],spk('lib',LI.v+i))})))},
 words(){srch('ابحث بالإنجليزية أو العربية',[...WORDS].sort((a,b)=>a.en.localeCompare(b.en)).map(w=>({k:(w.en+' '+w.ar).toLowerCase(),h:li(E(w.en),`<b style="color:var(--ink)">${esc(w.ar)}</b><br><span class="en" style="font-size:15px;font-weight:400">${esc(w.ex)}</span>`,spk(w.job,w.k*2+'|'+(w.k*2+1)))})))},
 phr(){let c='';B.innerHTML=PHR.map(p=>(p.c!==c?`<h2 style="padding:24px 0 4px;font-size:21px;color:var(--sun)">${c=p.c}</h2>`:'')+li(E(p.s[0]),p.s[1],spk('lib',p.i))).join('')},
 punct(){B.innerHTML=LIB.punct.map(p=>`<div class="li"><span class="ic" style="font-size:28px;font-weight:700"><span class="en">${p[0]}</span></span><div class="g"><b>${p[1]}</b><p class="mut">${p[2]}</p><span class="en" style="font-size:17px">${p[3]}</span></div></div>`).join('')},
 story(){B.innerHTML=`<p class="mut">تُفتح كل حلقة بعد إكمال درسها.</p>`+LEVELS.map((L,l)=>L.lessons.map((x,j)=>{const op=S.done[l+'-'+j]||S.demo;return`<button class="les" data-st="${l}-${j}" ${op?'':'disabled'} style="--lv:${COL[l]}"><span class="n">${op?l*5+j+1:IC.lock}</span><b class="en">${esc(x.s.t)}</b></button>`}).join('')).join('')},
 tips(){B.innerHTML=LIB.tips.map(t=>`<div class="li"><div class="g"><b style="color:var(--sun)">${t[0]}</b><p>${t[1]}</p></div></div>`).join('')}})[k]();
 B.addEventListener('click',e=>{const s=e.target.closest('[data-say]'),t=e.target.closest('[data-st]');if(s){const [j,a,b]=s.dataset.say.split('|');say(j,+a,+(b??a))}if(t){const [l,j]=t.dataset.st.split('-').map(Number);const v=over('',`<div class="lh"><button class="ic" data-x aria-label="رجوع">${IC.x}</button></div><div class="lb"></div>`);v.style.setProperty('--lv',COL[l]);$('[data-x]',v).onclick=()=>lib('story');storyView($('.lb',v),l,j)}})}

/* ---------- الدخول الأول وتحديد المستوى ---------- */
function who(edit){const o=over('',`<div class="lb" style="padding-top:max(9vh,40px);padding-bottom:40px" id="who"><div class="stack" style="gap:20px"><h1 style="font-size:32px">${edit?'اسمك في الشهادة':'رحلتك تبدأ من البحر وتنتهي عند القمة'}</h1>${edit?'':'<p style="font-size:17px">خمس مراحل، وقصة واحدة تتكشف درسًا بعد درس، واختبار حقيقي في نهاية كل مرحلة.</p>'}<label class="stack" style="gap:7px"><b>اسمك بالإنجليزية كما تريده في الشهادة</b><input id="nm" dir="ltr" maxlength="44" autocomplete="name" placeholder="Full name" value="${esc(S.name)}"></label><p data-e role="status" style="color:#ffb39f;min-height:28px"></p><button class="btn w" data-a>${edit?'حفظ':'حدّد مستواي (15 سؤالًا)'}</button>${edit?'<button class="btn gh w" data-c>رجوع</button>':'<button class="btn gh w" data-b>أبدأ من الصفر</button>'}</div></div>`,edit?null:()=>{});
 const ok=()=>{const v=$('#nm',o).value.trim().replace(/\s+/g,' ');if(!/^[A-Za-z][A-Za-z .'-]{2,43}$/.test(v)){$('[data-e]',o).textContent='اكتب الاسم بحروف إنجليزية، ثلاثة أحرف على الأقل.';$('#nm',o).focus();return false}S.name=v;save();return true};
 $('[data-a]',o).onclick=()=>{if(!ok())return;ac();edit?closeOver():placement()};const b=$('[data-b]',o);if(b)b.onclick=()=>{if(ok()){ac();closeOver()}};const c=$('[data-c]',o);if(c)c.onclick=()=>closeOver()}
function placement(){const it=Object.entries(PLACE).flatMap(([l,q])=>q.map(q=>({l,o:make(q)})));let i=0;const sc={};const o=over('',`<div class="lh"><div class="g" data-bar></div><span class="mut" data-c></span></div><div class="lb"></div><div class="foot"></div>`,()=>{});
 const end=()=>{let n=0;for(const L of LEVELS){if((sc[L.id]||0)>=2)n++;else break}n=Math.min(4,n);S.open=S.start=n;save();const L=LEVELS[n];$('.lb',o).innerHTML=`<div class="stack" style="text-align:center;padding-top:12vh"><p class="mut">نقطة انطلاقك</p><span class="big" style="color:${COL[n]};font-size:110px">${L.id}</span><h1>${L.name}</h1><p>${esc(L.desc)}.</p><p class="mut">${n?'المراحل السابقة مفتوحة لك أيضًا إن أردت مراجعتها.':'ستبني الأساس من أوله.'}</p></div>`;$('.foot',o).innerHTML='<button class="btn w" data-h>إلى الرحلة</button>';$('[data-h]',o).onclick=()=>closeOver()};
 const go=()=>{if(i>=it.length||i&&i%3===0&&(sc[it[i-1].l]||0)<2){end();return}const x=it[i];$('[data-bar]',o).innerHTML=bar(i/15);$('[data-c]',o).textContent=`${i+1} من 15`;$('.lb',o).innerHTML='<div data-q></div>';let a=null;$('.foot',o).innerHTML='<div class="row"><button class="btn gh" data-s>لا أعرف</button><button class="btn g" data-n disabled>التالي</button></div>';$('[data-q]',o).append(qView(x.o,null,v=>{a=v;$('[data-n]',o).disabled=false}));const nx=()=>{if(grade(x.o,a))sc[x.l]=(sc[x.l]||0)+1;i++;go()};$('[data-n]',o).onclick=nx;$('[data-s]',o).onclick=()=>{a=null;nx()}};go()}

/* ---------- التوقيع: نجوم تنزل من السماء وتكتب الاسم ---------- */
function splash(done){const sp=$('#splash'),cv=$('canvas',sp),red=matchMedia('(prefers-reduced-motion:reduce)').matches;let first=true;try{first=sessionStorage.q!=='1'&&localStorage.getItem('qimma.sp')!==day();sessionStorage.q='1';localStorage.setItem('qimma.sp',day())}catch{}
 const LEN=red?700:first?3300:1500,k=first?1:.42;let over=false;const end=()=>{if(over)return;over=true;sp.classList.add('off');setTimeout(()=>sp.remove(),460);done()};sp.onclick=end;
 const run=()=>{const r=Math.min(2,devicePixelRatio||1),W=cv.width=innerWidth*r,H=cv.height=innerHeight*r,g=cv.getContext('2d'),cy=H*.8,t=document.createElement('canvas');t.width=W;const c=t.getContext('2d',{willReadFrequently:true});c.font='100px "Mrs Saint Delafield",cursive';const fs=Math.min(140*r,100*W*.8/c.measureText('Wail Elzain').width);t.height=fs*2|0;c.font=`${fs}px "Mrs Saint Delafield",cursive`;c.textAlign='center';c.textBaseline='middle';c.fillStyle='#fff';c.fillText('Wail Elzain',W/2,t.height/2);
  const D=c.getImageData(0,0,W,t.height).data,P=[],stp=Math.max(2,Math.round(1.6*r));let x0=W,x1=0;for(let y=0;y<t.height;y+=stp)for(let x=0;x<W;x+=stp)if(D[(y*W+x)*4+3]>110){P.push([x,y]);x0=Math.min(x0,x);x1=Math.max(x1,x)}
  const pts=shuf(P).slice(0,1500).map(([x,y])=>{const u=(x-x0)/(x1-x0||1);return{x,y:y+cy-t.height/2,sx:x+(Math.random()-.5)*W*.7,sy:-Math.random()*H*.35,d:(250+u*1350+Math.random()*180)*k,z:(.7+Math.random()*.9)*r,h:Math.random()}});
  const sky=range(70).map(()=>[Math.random()*W,Math.random()*H*.5,(.4+Math.random())*r,Math.random()*6]);const t0=performance.now();
  const fr=n=>{if(over)return;const T=red?9e3:n-t0;g.clearRect(0,0,W,H);for(const s of sky){g.globalAlpha=.3+.35*Math.sin(T/500+s[3]);g.fillStyle='#fff';g.fillRect(s[0],s[1],s[2],s[2])}
   for(const p of pts){let e=(T-p.d)/(620*k);if(e<=0)continue;e=Math.min(1,e);const q=1-(1-e)**3,x=p.sx+(p.x-p.sx)*q+Math.sin(e*3.1)*26*r*(p.h-.5),y=p.sy+(p.y-p.sy)*q;g.globalAlpha=e<1?.35+.5*e:.9;g.fillStyle=p.h>.6?'#fff':p.h>.25?'#ffe3ae':'#ffb39a';const z=e<1?p.z*1.5:p.z;g.fillRect(x,y,z,e<1?z*(1+5*(1-e)):z)}
   const a=Math.max(0,Math.min(1,(T-1500*k)/(550*k)));if(a){g.globalAlpha=a;g.drawImage(t,0,cy-t.height/2)}
   const sh=(T-2050*k)/(700*k);if(sh>0&&sh<1){const X=x0+(x1-x0)*sh,G=g.createRadialGradient(X,cy,0,X,cy,fs*.75);G.addColorStop(0,'rgba(255,236,190,.85)');G.addColorStop(1,'rgba(255,200,115,0)');g.globalAlpha=Math.sin(sh*Math.PI);g.fillStyle=G;g.fillRect(X-fs,cy-fs,fs*2,fs*2)}
   g.globalAlpha=Math.min(1,T/500);g.fillStyle='#fbe9dc';g.font=`500 ${12.5*r}px "Alexandria Variable",sans-serif`;g.textAlign='center';g.fillText('Designed by',W/2,cy-fs*.86);g.globalAlpha=1;if(T<LEN||red&&n-t0<LEN)requestAnimationFrame(fr)};requestAnimationFrame(fr);setTimeout(end,LEN)};
 Promise.race([document.fonts?document.fonts.load('60px "Mrs Saint Delafield"','Wail'):0,new Promise(r=>setTimeout(r,700))]).then(()=>{try{run()}catch{end()}},()=>end())}
function boot(){render();if(S.exam){if(S.exam.end>Date.now()){exam();toast('عدت إلى اختبارك حيث توقفت')}else{const X=S.exam;result(X)}}else if(!S.name)who()}
// خطوط كنتورية في الخلفية
{const R=(cx,cy,n)=>range(n).map(i=>{const r=26+i*23,p=range(37).map(a=>{const t=a*Math.PI/18,q=r*(1+.13*Math.sin(t*3+i*.22)+.08*Math.cos(t*5-i*.3));return(cx+Math.cos(t)*q).toFixed(1)+' '+(cy+Math.sin(t)*q*.8).toFixed(1)});return'M'+p.join('L')+'Z'}).join('');$('#bg').insertAdjacentHTML('beforeend',`<svg viewBox="0 0 400 800" preserveAspectRatio="xMidYMid slice"><path d="${R(300,190,11)}${R(70,610,12)}" fill="none" stroke="#bfe9e2" stroke-width="1"/></svg>`)}
document.body.classList.toggle('lite',!!S.lite);render();// فتح رمز QR من شهادة: يعرض نتيجة التحقق مباشرة
const VQ=new URLSearchParams(location.search),VC=VQ.get('c');
if(VC){$('#splash').remove();const n=VQ.get('n')||'',r=verify(VC,n);ask(r?'الشهادة مطابقة':'الشهادة غير مطابقة',r?`${E(n)}<br>${r.k==='F'?'شهادة الكفاءة الشاملة':'اجتياز المستوى'} ${E(r.lv)}، الدرجة ${r.s} من 100<br>التاريخ ${E(r.d)}، المحاولة ${r.t}<br><span class="en mut">${esc(VC)}</span>`:'الاسم أو الرقم لا يطابق شهادة صادرة من التطبيق.','فتح التطبيق','').then(()=>{try{history.replaceState(null,'',location.pathname)}catch{}boot();link()})}
else splash(()=>{boot();link()});
if('serviceWorker'in navigator&&/^http/.test(location.protocol)&&!window.claude&&$('link[rel=manifest]')){let had=!!navigator.serviceWorker.controller;navigator.serviceWorker.register('sw.js').catch(()=>{});navigator.serviceWorker.addEventListener('controllerchange',()=>{if(had)toast('وصل تحديث جديد، وسيظهر عند فتح التطبيق المرة القادمة');had=true})}
