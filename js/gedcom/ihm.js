/* Required : GedcomConst */
/* Required : GedcomLang */
var GedcomIHM = {
	init : function() {
		$(GedcomConst.id.DETAIL_ID).hide();

		if (!GedcomConst.SHOW_LOG) {
			$(GedcomConst.id.LOG_ID).hide();
		}

		if (!GedcomConst.SHOW_DOWNLOAD) {
			$(GedcomConst.id.DOWNLOAD_ID).hide();
		}

		this.translate();
		this.initUpload();

		var select = $("language");
		select.value = GedcomLang.language;
		select.onchange = function() {
			GedcomIHM.changeLanguage(select.value);
		};
	},

	// Textes fixes de la page
	translate : function() {
		var index = GedcomLang.$.index;
		document.documentElement.lang = GedcomLang.language;
		document.title = index.title;
		$("appTitle").update(index.title);
		$("version").update(GedcomConst.VERSION);
		$("fileLabel").update(index.open);
		$("dropTitle").update(index.drop);
		$("language").writeAttribute("aria-label", index.language);
		$(GedcomConst.id.DOWNLOAD_ID).firstDescendant().update(index.download);
		$(GedcomConst.id.CLOSE_DETAIL_ID).update(index.close);
		$(GedcomConst.id.HISTORY_ID).firstDescendant().update(index.history);
		$(GedcomConst.id.LOG_ID).firstDescendant().update(index.log);
	},

	// Sans rechargement de page, pour conserver le fichier ouvert par le visiteur
	changeLanguage : function(language) {
		GedcomLang.setLanguage(language);
		try {
			localStorage.setItem("language", language);
		} catch (e) {
			// stockage interdit : le choix vaut jusqu'au rechargement
		}
		this.translate();
		GedcomPlugins.plugins.invoke("translate");
		if (parser.source) {
			this.reset();
			parser.parse(parser.source);
		}
	},

	// Vide l'affichage avant de (re)lire un fichier
	reset : function() {
		$$("#" + GedcomConst.id.HISTORY_ID + " > div[data-id]").invoke("remove");
		$(GedcomConst.id.HISTORY_ID).hide();
		$(GedcomConst.id.DETAIL_ID).hide();
		$(GedcomConst.id.CANVAS_ID).update("");
		viewer.root = null;
	},

	// Fichier choisi ou déposé : lu dans le navigateur, rien n'est envoyé
	openFile : function(file) {
		var invalid = function() {
			alert(GedcomLang.$.index.invalidFile + " : " + file.name);
		};
		file.arrayBuffer().then(function(buffer) {
					var text = GedcomParser.decode(new Uint8Array(buffer));
					// on ne touche pas à l'arbre affiché tant que le fichier n'est pas reconnu
					if (!/^\s*0 @[^@]+@ INDI/m.test(text)) {
						invalid();
						return;
					}
					window.history.replaceState(null, "", location.pathname + location.search);
					GedcomIHM.reset();
					parser.parse(text);
				}, invalid);
	},

	initUpload : function() {
		var input = $("file");
		input.onchange = function() {
			if (input.files[0]) {
				GedcomIHM.openFile(input.files[0]);
			}
			// permet de recharger le même fichier
			input.value = "";
		};

		var hasFiles = function(e) {
			return $A(e.dataTransfer.types).include("Files");
		};
		document.addEventListener("dragover", function(e) {
					if (hasFiles(e)) {
						e.preventDefault();
						document.body.addClassName("dropping");
					}
				});
		document.addEventListener("dragleave", function(e) {
					if (!e.relatedTarget) {
						document.body.removeClassName("dropping");
					}
				});
		document.addEventListener("drop", function(e) {
					if (hasFiles(e)) {
						e.preventDefault();
						document.body.removeClassName("dropping");
						GedcomIHM.openFile(e.dataTransfer.files[0]);
					}
				});
	},

	fillQuickValues : function(options) {
		var select = $(GedcomConst.id.QUICK_SELECT_ID);
		select.update("");

		options = [{
					text : "--- " + GedcomLang.$.index.quickSelect + " ---",
					value : ""
				}].concat(options);

		options.each(function(option) {
					select.appendChild(new Element("option").update(GedcomToolbox.escape(option.text)).writeAttribute("value", option.value));
				}, this);

	}
};